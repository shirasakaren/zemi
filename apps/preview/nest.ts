import 'reflect-metadata';
// A small in-page dispatcher for the API's existing decorated controller classes.
export const routes = [];
const deps = new Map(),
  argumentsByMethod = new WeakMap();
export function provide(key, value) {
  deps.set(key, value);
}
export function resolve(key) {
  if (!deps.has(key)) {
    const args = Reflect.getMetadata('design:paramtypes', key) || [];
    const instance = new key(...args.map((type, i) => resolve(key.overrides?.[i] ?? type)));
    provide(key, instance);
  }
  return deps.get(key);
}
export const Inject = (token) => (ctor, _, i) => {
  (ctor.overrides ??= {})[i] = token;
};
export const Controller =
  (path = '') =>
  (ctor) => {
    for (const route of routes)
      if (route.ctor === ctor) {
        const full = [path, route.path].filter(Boolean).join('/');
        route.pattern = new RegExp('^' + full.replace(/:([\w]+)/g, '(?<$1>[^/]+)') + '$');
        route.path = full;
      }
  };
const verb =
  (method) =>
  (path = '') =>
  (target, key) => {
    routes.push({
      method,
      path,
      ctor: target.constructor,
      key,
      args: argumentsByMethod.get(target[key]) ?? [],
    });
  };
export const Get = verb('GET'),
  Post = verb('POST'),
  Delete = verb('DELETE'),
  Put = verb('PUT'),
  Patch = verb('PATCH'),
  Sse = verb('SSE');
const param =
  (field) =>
  (...options) =>
  (target, key, i) => {
    const fn = target[key],
      bindings = argumentsByMethod.get(fn) ?? [];
    argumentsByMethod.set(fn, bindings);
    bindings[i] = (ctx) =>
      options.reduce(
        (value, option) =>
          typeof option === 'string'
            ? value[option]
            : option?.transform
              ? option.transform(value)
              : value,
        ctx[field],
      );
  };
export const Body = param('body'),
  Query = param('query'),
  Param = param('params'),
  Req = param('req'),
  Res = param('res'),
  UploadedFile = param('file'),
  Ip = param('ip'),
  UserAgent = param('ua'),
  CurrentAuth = param('auth'),
  CurrentAbility = param('ability'),
  CurrentPrincipal = param('principal');
export const Injectable = () => () => {};
export const ApiTags = Injectable,
  Header = Injectable,
  HttpCode = Injectable,
  UseInterceptors = Injectable,
  FileInterceptor = Injectable,
  UseGuards = Injectable,
  RequireCapability = Injectable,
  RequireSuperadmin = Injectable,
  Public = Injectable;
export class Logger {
  log() {}
  debug() {}
  warn(...args) {
    console.warn(...args);
  }
  error(...args) {
    console.error(...args);
  }
}
export class HttpException extends Error {
  constructor(
    public response,
    public status,
    options,
  ) {
    super(response.error.message, options);
  }
  getStatus() {
    return this.status;
  }
  getResponse() {
    return this.response;
  }
}
export const HttpStatus = {
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  GONE: 410,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  UNPROCESSABLE_ENTITY: 422,
  TOO_MANY_REQUESTS: 429,
  INTERNAL_SERVER_ERROR: 500,
  SERVICE_UNAVAILABLE: 503,
};
