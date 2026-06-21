import { getSheetsClient, SHEET_IDS } from '../src/config/sheets';

async function normalizeAllSheets() {
  console.log('Starting sheets normalization process...');
  const sheets = await getSheetsClient();

  for (const [siteCode, spreadsheetId] of Object.entries(SHEET_IDS)) {
    // Skip master list and expenses ledger
    if (siteCode === 'List' || siteCode === 'Expenses') continue;

    console.log(`Normalizing site sheet: ${siteCode} (${spreadsheetId})...`);

    try {
      // 1. Get current data
      const getResponse = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: 'A1:ZZ',
      });

      const rows = getResponse.data.values || [];
      if (rows.length === 0) {
        console.log(`Sheet for site ${siteCode} is empty. Skipping.`);
        continue;
      }

      // 2. Identify header structure
      // Some sheets might have two-row headers. Let's inspect first few rows.
      let headerRowIndex = 0;
      let dataStartRowIndex = 1;

      // Find where data actually starts (looking for first row that has a plot name/code in Col A or ID Marker in Col B)
      // and skip any empty/description rows
      for (let i = 0; i < Math.min(rows.length, 5); i++) {
        const row = rows[i];
        if (row && row[1] && row[1].trim() !== '' && row[1].toLowerCase() !== 'id marker') {
          dataStartRowIndex = i;
          headerRowIndex = i - 1 >= 0 ? i - 1 : 0;
          break;
        }
      }

      const rawHeaders = rows[headerRowIndex] || [];
      console.log(`Raw headers for ${siteCode}:`, rawHeaders.slice(0, 10));

      const normalizedRows: any[][] = [];
      // Push normalized headers
      const targetHeaders = [
        'Plot Location',
        'ID Marker',
        'Tree Circumference (inch)',
        'Inoculant Type',
        'Date of 1st Inoculation',
        'Date of 2nd Inoculation',
        'Baseline Status (April 2025)'
      ];

      // Identify visit columns in raw headers (headers starting at index 7 or looking like dates DD/MM/YY or DD/MM/YYYY)
      const visitColumns: { colIndex: number; header: string }[] = [];
      const dateRegex = /^\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}$/;

      for (let j = 0; j < rawHeaders.length; j++) {
        const headerText = rawHeaders[j]?.trim() || '';
        // If it looks like a date or is in the visit columns range
        if (dateRegex.test(headerText) || (j >= 7 && headerText !== '' && headerText.toLowerCase() !== 'id marker')) {
          // Standardize date format to DD/MM/YYYY if possible
          let formattedHeader = headerText;
          const parts = headerText.split(/[\/\-\.]/);
          if (parts.length === 3) {
            let [d, m, y] = parts;
            d = d.padStart(2, '0');
            m = m.padStart(2, '0');
            if (y.length === 2) {
              y = '20' + y; // Assume 20xx
            }
            formattedHeader = `${d}/${m}/${y}`;
          }
          visitColumns.push({ colIndex: j, header: formattedHeader });
        }
      }

      // Add visit columns to target headers
      for (const visitCol of visitColumns) {
        targetHeaders.push(visitCol.header);
      }
      normalizedRows.push(targetHeaders);

      // 3. Process data rows
      for (let r = dataStartRowIndex; r < rows.length; r++) {
        const row = rows[r];
        if (!row || row.length <= 1 || !row[1] || row[1].trim() === '') {
          continue; // Skip empty rows or rows without ID Marker
        }

        const idMarker = row[1].trim();

        // Map standard columns
        const plotLocation = row[0]?.trim() || siteCode;
        const circumference = row[2]?.trim() || '';
        const inoculantType = row[3]?.trim() || '';
        const date1 = row[4]?.trim() || '';
        const date2 = row[5]?.trim() || '';
        const baselineStatus = row[6]?.trim() || '';

        const normalizedRow = [
          plotLocation,
          idMarker,
          circumference,
          inoculantType,
          date1,
          date2,
          baselineStatus
        ];

        // Map visit columns
        for (const visitCol of visitColumns) {
          normalizedRow.push(row[visitCol.colIndex]?.trim() || '');
        }

        normalizedRows.push(normalizedRow);
      }

      // Pad all rows to match standard length
      const maxLength = targetHeaders.length;
      for (const row of normalizedRows) {
        while (row.length < maxLength) {
          row.push('');
        }
      }

      // Helper to convert column index to Excel column letter
      const getColumnLetter = (colIndex: number): string => {
        let temp = 0;
        let letter = '';
        let col = colIndex;
        while (col > 0) {
          temp = (col - 1) % 26;
          letter = String.fromCharCode(temp + 65) + letter;
          col = (col - temp - 1) / 26;
        }
        return letter || 'A';
      };

      const lastColLetter = getColumnLetter(maxLength);

      // 4. Write normalized data back to sheet (Warning: overwriting sheet!)
      // First, clear the entire sheet to make sure old leftover data is removed
      await sheets.spreadsheets.values.clear({
        spreadsheetId,
        range: 'A1:ZZ1000',
      });

      // Write new data
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `A1:${lastColLetter}${normalizedRows.length}`,
        valueInputOption: 'USER_ENTERED',
        requestBody: {
          values: normalizedRows,
        },
      });

      console.log(`Successfully normalized sheet for site ${siteCode}. Rows processed: ${normalizedRows.length}`);
    } catch (error) {
      console.error(`Error normalizing sheet for site ${siteCode}:`, (error as Error).message);
    }
  }

  console.log('Sheets normalization process completed.');
}

normalizeAllSheets();
