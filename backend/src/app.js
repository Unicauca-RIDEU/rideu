import express from "express";
import { authRouter } from "./routes/authRoutes.js";
import { chatRouter } from "./routes/chatRoutes.js";
import { historialRouter } from "./routes/historialRoutes.js";
import { reservaRouter } from "./routes/reservaRoutes.js";
import { sedeRouter } from "./routes/sedeRoutes.js";
import { trayectoRouter } from "./routes/trayectoRoutes.js";
import { vehiculoRouter } from "./routes/vehiculoRoutes.js";

export function createApp() {
  const app = express();
  app.use(express.json());
  app.use("/api/auth", authRouter);
  app.use("/api/vehiculos", vehiculoRouter);
  app.use("/api/trayectos", trayectoRouter);
  app.use("/api/sedes", sedeRouter);
  app.use("/api/historial", historialRouter);
  app.use("/api/reservas", reservaRouter);
  app.use("/api/chat", chatRouter);
  app.use("/api", (_req, res) => {
    res.status(404).json({ mensaje: "La ruta solicitada no existe." });
  });
  app.use((error, _req, res, next) => {
    if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
      return res.status(400).json({ mensaje: "El cuerpo de la solicitud no es JSON válido." });
    }
    return next(error);
  });
  return app;
}
