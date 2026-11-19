import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/server";
import { auth, reply, type Ctx } from "./tools";
import { createMasked, listMasked, setMaskedEnabled } from "./masked";

// Masked addresses need the mail server's "settings" scope. If this connector's sign-in
// doesn't carry it, the server refuses and the error tells Claude to point to the web page.
const PAGE_HINT = "If this fails with a permission error, the user can manage masked addresses at the masked email page instead.";

export function registerMaskedTools(server: McpServer) {
  server.registerTool(
    "list_masked_emails",
    {
      title: "List masked email addresses",
      description: `Lists your masked (throwaway) addresses with what each is for and whether it's on. ${PAGE_HINT}`,
      inputSchema: z.object({}),
      annotations: { readOnlyHint: true },
    },
    async (_a, ctx) => {
      const { token } = await auth(ctx as Ctx);
      const { items } = await listMasked(token);
      return reply(items.map((m) => ({ id: m.id, email: m.email, for: m.description, on: m.enable })));
    },
  );

  server.registerTool(
    "create_masked_email",
    {
      title: "Create a masked email address",
      description: `Makes a new masked address that delivers to your inbox, for signing up somewhere without giving out your real address. ${PAGE_HINT}`,
      inputSchema: z.object({ for: z.string().describe("What it's for, like 'shein'. Becomes the start of the address.") }),
    },
    async (a, ctx) => {
      const { token } = await auth(ctx as Ctx);
      const m = await createMasked(token, a.for);
      return reply({ email: m.email, for: m.description });
    },
  );

  server.registerTool(
    "set_masked_email",
    {
      title: "Turn a masked email address on or off",
      description: "Switches a masked address off (mail to it stops) or back on. Find the id with list_masked_emails.",
      inputSchema: z.object({ id: z.string(), on: z.boolean() }),
      annotations: { destructiveHint: false },
    },
    async (a, ctx) => {
      const { token } = await auth(ctx as Ctx);
      await setMaskedEnabled(token, a.id, a.on);
      return reply(a.on ? "Turned on." : "Turned off. Mail to it stops.");
    },
  );
}
