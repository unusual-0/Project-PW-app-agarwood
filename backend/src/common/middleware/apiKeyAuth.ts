import { Request, Response, NextFunction } from 'express';
import { StatusCodes } from 'http-status-codes';
import { env } from '@/common/utils/envConfig';

export function apiKeyAuth(req: Request, res: Response, next: NextFunction): void {
  const apiKey = req.headers['x-api-key'];

  if (!apiKey || apiKey !== env.API_KEY) {
    res.status(StatusCodes.UNAUTHORIZED).json({
      success: false,
      message: 'Invalid or missing API key',
      statusCode: StatusCodes.UNAUTHORIZED,
    });
    return;
  }

  next();
}
