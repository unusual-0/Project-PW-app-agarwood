import { StatusCodes } from 'http-status-codes';
import { getSheetsClient, SHEET_IDS } from '@/config/sheets';
import { ResponseStatus, ServiceResponse } from '@/common/models/serviceResponse';

export interface ExpensePayload {
  date: string; // YYYY-MM-DD
  description: string;
  type: 'expense' | 'other_expense' | 'transaction';
  amount: number;
}

export class ExpensesService {
  private formatDateToDMYYYY(dateStr: string): string {
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const year = parts[0];
      const month = parseInt(parts[1], 10).toString();
      const day = parseInt(parts[2], 10).toString();
      return `${day}/${month}/${year}`;
    }
    return dateStr;
  }

  public async logExpense(payload: ExpensePayload): Promise<ServiceResponse<{ newBalance: number } | null>> {
    const { date, description, type, amount } = payload;
    const spreadsheetId = SHEET_IDS.Expenses;

    if (!spreadsheetId) {
      return new ServiceResponse(ResponseStatus.Failed, 'Expenses sheet ID not configured', null, StatusCodes.INTERNAL_SERVER_ERROR);
    }

    try {
      const sheets = await getSheetsClient();
      
      // 1. Fetch existing values to determine last row and last balance
      const response = await sheets.spreadsheets.values.get({
        spreadsheetId,
        range: 'A:E',
      });

      const rows = response.data.values || [];
      let lastBalance = 0;

      if (rows.length > 1) {
        const lastRow = rows[rows.length - 1];
        const lastBalanceStr = lastRow[4]; // Column E (index 4)
        if (lastBalanceStr) {
          // Remove commas, symbols and parse as float
          const parsed = parseFloat(lastBalanceStr.replace(/,/g, ''));
          if (!isNaN(parsed)) {
            lastBalance = parsed;
          }
        }
      }

      // 2. Calculate new balance
      const isDebit = type === 'expense' || type === 'other_expense';
      const debitValue = isDebit ? amount : null;
      const creditValue = !isDebit ? amount : null;
      const newBalance = lastBalance + (creditValue || 0) - (debitValue || 0);

      // 3. Prepare the new row
      const formattedDate = this.formatDateToDMYYYY(date);
      const newRow = [
        formattedDate,
        description,
        debitValue !== null ? debitValue.toFixed(2) : '',
        creditValue !== null ? creditValue.toFixed(2) : '',
        newBalance.toFixed(2),
      ];

      // 4. Append to the sheet
      await sheets.spreadsheets.values.append({
        spreadsheetId,
        range: 'A1',
        valueInputOption: 'USER_ENTERED',
        requestBody: {
          values: [newRow],
        },
      });

      return new ServiceResponse(
        ResponseStatus.Success,
        'Expense logged successfully',
        { newBalance },
        StatusCodes.OK
      );
    } catch (error) {
      return new ServiceResponse(
        ResponseStatus.Failed,
        `Error logging expense: ${(error as Error).message}`,
        null,
        StatusCodes.INTERNAL_SERVER_ERROR
      );
    }
  }
}

export const expensesService = new ExpensesService();
