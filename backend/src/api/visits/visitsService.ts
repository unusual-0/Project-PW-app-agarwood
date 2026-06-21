import { StatusCodes } from 'http-status-codes';
import { getSheetsClient, SHEET_IDS } from '@/config/sheets';
import { ResponseStatus, ServiceResponse } from '@/common/models/serviceResponse';

export interface VisitEntry {
  idMarker: string;
  logType: 'healthy' | 'damage' | 'cut';
  note: string;
}

export interface VisitPayload {
  plotCode: string;
  visitDate: string; // YYYY-MM-DD
  entries: VisitEntry[];
}

export class VisitsService {
  private formatDateToDDMMYYYY(dateStr: string): string {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const [year, month, day] = parts;
      return `${day}/${month}/${year}`;
    }
    return dateStr;
  }

  public async upsertVisitColumn(payload: VisitPayload): Promise<ServiceResponse<{ success: boolean; columnCreated: boolean } | null>> {
    const { plotCode, visitDate, entries } = payload;
    const spreadsheetId = SHEET_IDS[plotCode];

    if (!spreadsheetId) {
      return new ServiceResponse(ResponseStatus.Failed, `Invalid plot code: ${plotCode}`, null, StatusCodes.BAD_REQUEST);
    }

    try {
      const sheets = await getSheetsClient();
      
      // 1. Fetch current data
      const getResponse = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: 'A1:ZZ',
      });

      const rows = getResponse.data.values || [];
      
      // If the sheet is empty, initialize the header row
      if (rows.length === 0) {
        rows.push([
          'Plot Location',
          'ID Marker',
          'Tree Circumference (inch)',
          'Inoculant Type',
          'Date of 1st Inoculation',
          'Date of 2nd Inoculation',
          'Baseline Status (April 2025)'
        ]);
      }

      const headers = rows[0];
      const targetHeader = this.formatDateToDDMMYYYY(visitDate);

      // 2. Find or create the visit date column
      let colIndex = -1;
      // Visit columns start from Column H (index 7)
      for (let i = 7; i < headers.length; i++) {
        if (headers[i]?.trim() === targetHeader) {
          colIndex = i;
          break;
        }
      }

      let columnCreated = false;
      if (colIndex === -1) {
        // Create new column header
        colIndex = headers.length;
        if (colIndex < 7) {
          // If the sheet has fewer than 7 columns, pad the header first
          while (headers.length < 7) {
            headers.push('');
          }
          colIndex = 7;
        }
        headers[colIndex] = targetHeader;
        columnCreated = true;
      }

      // 3. Update or insert rows
      for (const entry of entries) {
        const { idMarker, logType, note } = entry;
        const normalizedId = idMarker.trim();
        
        // Find existing tree row by ID Marker (Column B, index 1)
        let treeRowIndex = -1;
        for (let r = 1; r < rows.length; r++) {
          if (rows[r] && rows[r][1]?.trim().toLowerCase() === normalizedId.toLowerCase()) {
            treeRowIndex = r;
            break;
          }
        }

        const cellValue = note.trim() || (logType === 'healthy' ? 'ok' : logType);

        if (treeRowIndex !== -1) {
          // Update existing row
          // Pad row to have cells up to colIndex
          while (rows[treeRowIndex].length <= colIndex) {
            rows[treeRowIndex].push('');
          }
          rows[treeRowIndex][colIndex] = cellValue;
        } else {
          // Create a new row for the newly discovered tree
          const newRow = [
            plotCode,       // Plot Location
            normalizedId,   // ID Marker
            '',             // Tree Circumference
            '',             // Inoculant Type
            '',             // Date of 1st Inoculation
            '',             // Date of 2nd Inoculation
            ''              // Baseline Status
          ];
          while (newRow.length <= colIndex) {
            newRow.push('');
          }
          newRow[colIndex] = cellValue;
          rows.push(newRow);
        }
      }

      // Ensure all rows are padded to match header length so the range update is neat
      const maxColLength = Math.max(...rows.map(r => r.length));
      for (const row of rows) {
        while (row.length < maxColLength) {
          row.push('');
        }
      }

      // 4. Update the sheet in one batch call
      await sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `A1:${this.columnToLetter(maxColLength)}${rows.length}`,
        valueInputOption: 'USER_ENTERED',
        requestBody: {
          values: rows,
        },
      });

      return new ServiceResponse(
        ResponseStatus.Success,
        'Visit logged successfully',
        { success: true, columnCreated },
        StatusCodes.OK
      );
    } catch (error) {
      return new ServiceResponse(
        ResponseStatus.Failed,
        `Error logging visit: ${(error as Error).message}`,
        null,
        StatusCodes.INTERNAL_SERVER_ERROR
      );
    }
  }

  // Helper to convert 1-based column number to A-Z letter notation
  private columnToLetter(column: number): string {
    let temp = 0;
    let letter = '';
    while (column > 0) {
      temp = (column - 1) % 26;
      letter = String.fromCharCode(temp + 65) + letter;
      column = (column - temp - 1) / 26;
    }
    return letter || 'A';
  }
}

export const visitsService = new VisitsService();
