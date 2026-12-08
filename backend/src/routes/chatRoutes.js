import { Router } from "express";
import { responderMensaje } from "../controllers/chatController.js";
import { requiereSesion } from "../middleware/requiereSesion.js";

export const chatRouter = Router();

chatRouter.post("/", requiereSesion, responderMensaje);
