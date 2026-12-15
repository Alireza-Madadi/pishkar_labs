import * as oidc from "openid-client";

export type Identity = { owner: string; telegramId: string };
export type Login = {
  start: () => Promise<{ url: string; state: string; nonce: string; verifier: string }>;
  finish: (url: URL, exchange: { state: string; nonce: string; verifier: string }) => Promise<Identity>;
  callback: URL;
};

const issuer = "https://oauth.telegram.org";

export function telegramLogin(clientId: string, secret: string, origin: string, allowedId: string): Login {
  const callback = new URL("/labs/api/v1/auth/telegram/callback", origin);
  let pending: Promise<oidc.Configuration> | undefined;
  const config = () => pending ??= oidc.discovery(new URL(issuer), clientId, {
    id_token_signed_response_alg: "RS256"
  }, oidc.ClientSecretBasic(secret), {
    timeout: 5, execute: [oidc.enableNonRepudiationChecks]
  }).catch((error: unknown) => { pending = undefined; throw error; });
  return {
    callback,
    async start() {
      const state = oidc.randomState();
      const nonce = oidc.randomNonce();
      const verifier = oidc.randomPKCECodeVerifier();
      const url = oidc.buildAuthorizationUrl(await config(), {
        redirect_uri: callback.href, scope: "openid profile", response_type: "code",
        state, nonce, code_challenge_method: "S256", code_challenge: await oidc.calculatePKCECodeChallenge(verifier)
      });
      return { url: url.href, state, nonce, verifier };
    },
    async finish(url, exchange) {
      const tokens = await oidc.authorizationCodeGrant(await config(), url, {
        expectedState: exchange.state, expectedNonce: exchange.nonce, pkceCodeVerifier: exchange.verifier, idTokenExpected: true
      });
      const claims = tokens.claims();
      if (!claims || claims.iss !== issuer || !claims.sub || typeof claims.id !== "number" ||
          !Number.isSafeInteger(claims.id) || claims.id <= 0 || String(claims.id) !== allowedId) {
        throw new Error("Unapproved Telegram identity");
      }
      return { owner: JSON.stringify([claims.iss, claims.sub]), telegramId: String(claims.id) };
    }
  };
}
