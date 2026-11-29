import { createAuthClient } from "better-auth/client";
import { twoFactorClient } from "better-auth/client/plugins";

// Cliente do navegador: login e segundo factor passam pela API (/api/auth), com limite de tentativas.
export const authCliente = createAuthClient({ plugins: [twoFactorClient()] });
