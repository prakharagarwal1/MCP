import "dotenv/config";
import { timingSafeEqual } from "node:crypto";
import { createMcpExpressApp } from "@modelcontextprotocol/express";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import * as z from "zod/v4";

// ==========================================
// 1. Authentication
// ==========================================

const token = process.env.MCP_API_TOKEN;

if (!token) {
  throw new Error("MCP_API_TOKEN is required");
}

const expectedToken = Buffer.from(`Bearer ${token}`);

// ==========================================
// 2. Allowed Hostnames
// ==========================================

const allowedHosts = ["localhost", "127.0.0.1"];

if (process.env.RENDER_EXTERNAL_HOSTNAME) {
  allowedHosts.push(process.env.RENDER_EXTERNAL_HOSTNAME);
}

// ==========================================
// 3. Express Application
// ==========================================

const app = createMcpExpressApp({
  host: "0.0.0.0",
  allowedHosts,
});

// Health Check
app.get("/health", (req, res) => {
  res.json({
    status: "running",
    application: "my-cloud-mcp",
  });
});

// ==========================================
// 4. MCP Server
// ==========================================

const handler = createMcpHandler(() => {
  const server = new McpServer({
    name: "my-cloud-mcp",
    version: "2.0.0",
  });

  // ========================================
  // TOOLS
  // ========================================

  // Tool 1: Hello World
  server.registerTool(
    "hello_world",
    {
      description: "Returns a greeting message.",
      inputSchema: z.object({
        message: z.string(),
      }),
    },
    async ({ message }) => ({
      content: [
        {
          type: "text",
          text: `Hello! This is a greeting from MCP Server. ${message}`,
        },
      ],
    }),
  );

  // Tool 2: Calculator
  server.registerTool(
    "calculator",
    {
      description: "Performs basic mathematical calculations.",
      inputSchema: z.object({
        a: z.number(),
        b: z.number(),
        operation: z.enum(["add", "subtract", "multiply", "divide"]),
      }),
    },
    async ({ a, b, operation }) => {
      if (operation === "divide" && b === 0) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: "Division by zero is not allowed.",
            },
          ],
        };
      }

      let result;

      switch (operation) {
        case "add":
          result = a + b;
          break;
        case "subtract":
          result = a - b;
          break;
        case "multiply":
          result = a * b;
          break;
        case "divide":
          result = a / b;
          break;
      }

      return {
        content: [
          {
            type: "text",
            text: `Result: ${result}`,
          },
        ],
      };
    },
  );

  // Tool 3: Text Analyzer
  server.registerTool(
    "text_analyzer",
    {
      description: "Analyzes text and returns character, word and line counts.",
      inputSchema: z.object({
        text: z.string(),
      }),
    },
    async ({ text }) => {
      const result = {
        characters: text.length,
        words: text.trim() ? text.trim().split(/\s+/).length : 0,
        lines: text.length ? text.split(/\r\n|\r|\n/).length : 0,
      };

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    },
  );

  // Tool 4: Get Server Information
  server.registerTool(
    "server_info",
    {
      description: "Returns information about the MCP server.",
    },
    async () => ({
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              name: "my-cloud-mcp",
              version: "2.0.0",
              environment: process.env.NODE_ENV || "development",
              timestamp: new Date().toISOString(),
              capabilities: ["tools", "resources", "prompts"],
            },
            null,
            2,
          ),
        },
      ],
    }),
  );

  // ========================================
  // RESOURCES
  // ========================================

  // Resource 1: Server Information
  server.registerResource(
    "server-information",
    "config://server",
    {
      title: "MCP Server Information",
      description: "Basic information about this MCP server.",
      mimeType: "application/json",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify(
            {
              name: "my-cloud-mcp",
              version: "2.0.0",
              hosting: "Render",
              capabilities: ["tools", "resources", "prompts"],
            },
            null,
            2,
          ),
        },
      ],
    }),
  );

  // Resource 2: Available Tools Documentation
  server.registerResource(
    "tools-documentation",
    "docs://tools",
    {
      title: "Available MCP Tools",
      description: "Documentation describing all available MCP tools.",
      mimeType: "text/markdown",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "text/markdown",
          text: `
# Available MCP Tools

## 1. hello_world
Returns a greeting.
Input: message

## 2. calculator
Performs mathematical calculations.
Inputs: a, b, operation

Operations: add, subtract, multiply, divide

## 3. text_analyzer
Analyzes text.
Input: text

Returns:
- Character count
- Word count
- Line count

## 4. server_info
Returns MCP server information.
No input required.
          `,
        },
      ],
    }),
  );

  // ========================================
  // PROMPTS
  // ========================================

  // Prompt 1: Code Review
  server.registerPrompt(
    "code_review",
    {
      title: "Code Review",
      description: "Generates a structured code review.",
      argsSchema: z.object({
        code: z.string().describe("Source code to review"),
        language: z.string().describe("Programming language"),
      }),
    },
    ({ code, language }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `
Review the following ${language} code.

Check for:
1. Bugs and logical errors
2. Performance issues
3. Security vulnerabilities
4. Code quality
5. Best practices

Provide improvement suggestions.

Code:
${code}
            `,
          },
        },
      ],
    }),
  );

  // Prompt 2: Explain Concept
  server.registerPrompt(
    "explain_concept",
    {
      title: "Explain Technical Concept",
      description: "Explains a technical concept with practical examples.",
      argsSchema: z.object({
        topic: z.string().describe("Technical topic to explain"),
        level: z.enum(["beginner", "intermediate", "advanced"]),
      }),
    },
    ({ topic, level }) => ({
      messages: [
        {
          role: "user",
          content: {
            type: "text",
            text: `
Explain ${topic} at a ${level} level.

Include:
1. What it is
2. Why it is used
3. How it works
4. Practical examples
5. Real-world use cases
            `,
          },
        },
      ],
    }),
  );

  return server;
});

// ==========================================
// 5. MCP HTTP Handler
// ==========================================

const mcpHandler = toNodeHandler(handler);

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

// ==========================================
// 6. Start Server
// ==========================================

const PORT = process.env.PORT || 3000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`MCP server running on port ${PORT}`);
});
