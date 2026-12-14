import { httpServer } from "./app";
import { config } from "./app/config";

const server = httpServer.listen(config.app.PORT, () => {
  console.log(`Server process ${process.pid} running on port ${config.app.PORT}`);
  console.log(`Environment: ${config.app.NODE_ENV || process.env.NODE_ENV}`);
  console.log(`Local URL: http://localhost:${config.app.PORT}`);
});

process.on("SIGTERM", () => {
  console.log("SIGTERM received, shutting down gracefully");
  server.close(() => {
    console.log("Server terminated");
    process.exit(0);
  });
});

process.on("SIGINT", () => {
  console.log("SIGINT received, shutting down gracefully");
  server.close(() => {
    console.log("Server terminated");
    process.exit(0);
  });
});

process.on("uncaughtException", (err) => {
  console.error("Uncaught Exception:", err);
  process.exit(1);
});

process.on("unhandledRejection", (reason, promise) => {
  console.error("Unhandled Rejection at:", promise, "reason:", reason);
  server.close(() => {
    process.exit(1);
  });
});
