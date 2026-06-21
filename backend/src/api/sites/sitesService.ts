import { StatusCodes } from 'http-status-codes';
import { getSheetsClient, SHEET_IDS } from '@/config/sheets';
import { ResponseStatus, ServiceResponse } from '@/common/models/serviceResponse';

export interface Site {
  dateOfPurchase: string;
  location: string;
  numberOfTrees: number;
  price: string;
  averageCostPerTree: string;
  termLength: string;
  endOfTerm: string;
  plotCode: string;
  comments: string;
  status: string;
}

export interface Tree {
  plotLocation: string;
  idMarker: string;
  circumference: string;
  inoculantType: string;
  date1stInoculation: string;
  date2ndInoculation: string;
  baselineStatus: string;
  lastKnownStatus: string;
}

export class SitesService {
  // GET /api/sites
  public async getSites(): Promise<ServiceResponse<Site[] | null>> {
    try {
      const sheets = await getSheetsClient();
      const response = await sheets.spreadsheets.values.get({
        spreadsheetId: SHEET_IDS.List,
        range: 'List!A2:J',
      });

      const rows = response.data.values || [];
      const sites: Site[] = [];

      for (const row of rows) {
        // Skip total row or empty rows
        if (!row[7] || row[0]?.toLowerCase() === 'total' || row[7]?.toLowerCase() === 'total') {
          continue;
        }

        // Clean plot code - hingazia might have notes
        let plotCode = row[7].trim();
        if (plotCode.toLowerCase() === 'numbers only') {
          plotCode = 'Hingazia';
        }

        sites.push({
          dateOfPurchase: row[0] || '',
          location: row[1] || '',
          numberOfTrees: parseInt(row[2]?.replace(/,/g, '') || '0', 10),
          price: row[3] || '',
          averageCostPerTree: row[4] || '',
          termLength: row[5] || '',
          endOfTerm: row[6] || '',
          plotCode,
          comments: row[8] || '',
          status: row[9] || '',
        });
      }

      return new ServiceResponse(ResponseStatus.Success, 'Sites retrieved successfully', sites, StatusCodes.OK);
    } catch (error) {
      return new ServiceResponse(
        ResponseStatus.Failed,
        `Error retrieving sites: ${(error as Error).message}`,
        null,
        StatusCodes.INTERNAL_SERVER_ERROR
      );
    }
  }

  // GET /api/sites/:plotCode/trees
  public async getTreesForSite(plotCode: string): Promise<ServiceResponse<Tree[] | null>> {
    try {
      const spreadsheetId = SHEET_IDS[plotCode];
      if (!spreadsheetId) {
        return new ServiceResponse(ResponseStatus.Failed, `Site code not found: ${plotCode}`, null, StatusCodes.NOT_FOUND);
      }

      const sheets = await getSheetsClient();
      
      // Get all cells in the sheet. Since we don't know the exact sheet name,
      // we get the first sheet's properties or read range 'A:ZZ'.
      // If we read 'A1:ZZ' it gets everything.
      const response = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: 'A1:ZZ',
      });

      const rows = response.data.values || [];
      if (rows.length === 0) {
        return new ServiceResponse(ResponseStatus.Success, 'No trees found', [], StatusCodes.OK);
      }

      const headers = rows[0];
      const trees: Tree[] = [];

      for (let i = 1; i < rows.length; i++) {
        const row = rows[i];
        // Skip empty row or row without ID Marker
        if (!row || row.length <= 1 || !row[1] || row[1].trim() === '') {
          continue;
        }

        const idMarker = row[1].trim();

        // Determine last known status: iterate from end of row back to baseline status (index 6)
        let lastKnownStatus = '';
        for (let colIndex = row.length - 1; colIndex >= 6; colIndex--) {
          const val = row[colIndex];
          if (val && val.trim() !== '') {
            lastKnownStatus = val.trim();
            break;
          }
        }

        trees.push({
          plotLocation: row[0] || '',
          idMarker,
          circumference: row[2] || '',
          inoculantType: row[3] || '',
          date1stInoculation: row[4] || '',
          date2ndInoculation: row[5] || '',
          baselineStatus: row[6] || '',
          lastKnownStatus: lastKnownStatus || 'Unknown',
        });
      }

      return new ServiceResponse(ResponseStatus.Success, `Trees retrieved for site ${plotCode}`, trees, StatusCodes.OK);
    } catch (error) {
      return new ServiceResponse(
        ResponseStatus.Failed,
        `Error retrieving trees: ${(error as Error).message}`,
        null,
        StatusCodes.INTERNAL_SERVER_ERROR
      );
    }
  }
}

export const sitesService = new SitesService();
