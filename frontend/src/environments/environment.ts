export const environment = {
  production: true,
  // API Gateway base URL. In Docker the SPA is served by nginx which proxies
  // /api to the gateway; at build/runtime the same-origin path is used.
  apiUrl: '',
};
