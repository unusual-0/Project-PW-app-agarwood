import express, { Request, Response, Router } from 'express';
import { z } from 'zod';
import { visitsService } from './visitsService';
import { handleServiceResponse, validateRequest } from '@/common/utils/httpHandlers';
import { apiKeyAuth } from '@/common/middleware/apiKeyAuth';

const VisitEntrySchema = z.object({
  idMarker: z.string().min(1, 'ID Marker is required'),
  logType: z.enum(['healthy', 'damage', 'cut']),
  note: z.string(),
});

const PostVisitSchema = z.object({
  body: z.object({
    plotCode: z.string().min(1, 'Plot code is required'),
    visitDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Visit date must be in YYYY-MM-DD format'),
    entries: z.array(VisitEntrySchema).min(1, 'At least one entry is required'),
  }),
});

export const visitsRouter: Router = (() => {
  const router = express.Router();

  // Apply API key authentication
  router.use(apiKeyAuth);

  router.post('/', validateRequest(PostVisitSchema), async (req: Request, res: Response) => {
    const serviceResponse = await visitsService.upsertVisitColumn(req.body);
    return handleServiceResponse(serviceResponse, res);
  });

  return router;
})();
