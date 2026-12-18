import "dotenv/config";
import { timingSafeEqual } from "node:crypto";
import { createMcpExpressApp } from "@modelcontextprotocol/express";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";

// Authentication
const token = process.env.MCP_API_TOKEN;

if (!token) {
  throw new Error("MCP_API_TOKEN is required");
}

const expectedToken = Buffer.from(`Bearer ${token}`);

// Allowed hostnames
const allowedHosts = ["localhost", "127.0.0.1"];

if (process.env.RENDER_EXTERNAL_HOSTNAME) {
  allowedHosts.push(process.env.RENDER_EXTERNAL_HOSTNAME);
}

// Create Express application
const app = createMcpExpressApp({
  host: "0.0.0.0",
  allowedHosts,
});

// Health check
app.get("/health", (req, res) => {
  res.json({
    status: "running",
    application: "my-cloud-mcp",
  });
});

// Create MCP server
const handler = createMcpHandler(() => {
  const server = new McpServer({
    name: "my-cloud-mcp",
    version: "1.0.0",
  });

  // Register a sample tool
  server.registerTool(
    "hello_world",
    {
      description: "Returns a greeting",
      inputSchema: z.object({
        message: z.string(),
      }),
    },
    async ({ message }) => {
      return {
        content: [
          {
            type: "text",
            text: `Hello! ${message}`,
          },
        ],
      };
    },
  );

  return server;
});

const mcpHandler = toNodeHandler(handler);

// MCP endpoint authentication
app.all("/mcp", (req, res) => {
  const suppliedToken = Buffer.from(req.get("authorization") ?? "");

  const authorized =
    suppliedToken.length === expectedToken.length &&
    timingSafeEqual(suppliedToken, expectedToken);

  if (!authorized) {
    return res.status(401).json({
      error: "Unauthorized",
    });
  }

  void mcpHandler(req, res, req.body);
});

// Start server
const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`MCP server running on port ${PORT}`);
});
