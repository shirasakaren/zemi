export const cookies = async () => ({ get: () => ({ value: 'preview' }) });
export const headers = async () =>
  new Headers({
    'x-zemi-pathname':
      location.pathname.slice(import.meta.env.BASE_URL.length - 1) + location.search,
  });
