import express, { Request, Response, Router } from 'express';
import { StatusCodes } from 'http-status-codes';
import { apiKeyAuth } from '@/common/middleware/apiKeyAuth';
import { ResponseStatus, ServiceResponse } from '@/common/models/serviceResponse';
import { handleServiceResponse } from '@/common/utils/httpHandlers';

export const healthRouter: Router = (() => {
  const router = express.Router();

  // Apply API key authentication
  router.use(apiKeyAuth);

  router.get('/', (_req: Request, res: Response) => {
    const serviceResponse = new ServiceResponse(
      ResponseStatus.Success,
      'API is online and authenticated',
      { success: true },
      StatusCodes.OK
    );
    return handleServiceResponse(serviceResponse, res);
  });

  return router;
})();
