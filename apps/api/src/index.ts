import "dotenv/config";
import express from "express";

const app = express();
const port = Number(process.env.PORT ?? 3000);

app.disable("x-powered-by");
app.use(express.json());

app.get("/health", (_request, response) => {
  response.status(200).json({
    status: "ok",
    service: "menugo-api",
  });
});

app.listen(port, "127.0.0.1", () => {
  console.log(`MenuGo API listening at http://127.0.0.1:${port}`);
});
