import express, { Request, Response, Router } from 'express';
import { sitesService } from './sitesService';
import { handleServiceResponse } from '@/common/utils/httpHandlers';
import { apiKeyAuth } from '@/common/middleware/apiKeyAuth';

export const sitesRouter: Router = (() => {
  const router = express.Router();

  // Apply API key authentication
  router.use(apiKeyAuth);

  router.get('/', async (_req: Request, res: Response) => {
    const serviceResponse = await sitesService.getSites();
    return handleServiceResponse(serviceResponse, res);
  });

  router.get('/:plotCode/trees', async (req: Request, res: Response) => {
    const { plotCode } = req.params;
    const serviceResponse = await sitesService.getTreesForSite(plotCode);
    return handleServiceResponse(serviceResponse, res);
  });

  return router;
})();
