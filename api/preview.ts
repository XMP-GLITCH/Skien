import { handlePreview } from '../server/preview.js';

export const GET = (req: Request) => handlePreview(req);
