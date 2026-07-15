import express from 'express';
import { issueSpeechToken } from '../services/speechToken.js';

export const speechRouter = express.Router();

speechRouter.get('/token', async (req, res, next) => {
  try {
    const token = await issueSpeechToken();
    res.set('Cache-Control', 'no-store');
    res.json(token);
  } catch (error) {
    next(error);
  }
});

export default speechRouter;
