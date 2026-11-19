import { loginRedirect } from "@/lib/masked";

export const GET = (req: Request) => loginRedirect(req);
