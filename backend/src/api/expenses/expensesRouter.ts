import express, { Request, Response, Router } from 'express';
import { z } from 'zod';
import { expensesService } from './expensesService';
import { handleServiceResponse, validateRequest } from '@/common/utils/httpHandlers';
import { apiKeyAuth } from '@/common/middleware/apiKeyAuth';

const PostExpenseSchema = z.object({
  body: z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be in YYYY-MM-DD format'),
    description: z.string().min(1, 'Description is required'),
    type: z.enum(['expense', 'other_expense', 'transaction']),
    amount: z.number().positive('Amount must be positive'),
  }),
});

export const expensesRouter: Router = (() => {
  const router = express.Router();

  // Apply API key authentication
  router.use(apiKeyAuth);

  router.post('/', validateRequest(PostExpenseSchema), async (req: Request, res: Response) => {
    const serviceResponse = await expensesService.logExpense(req.body);
    return handleServiceResponse(serviceResponse, res);
  });

  return router;
})();
