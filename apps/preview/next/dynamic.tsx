import { lazy, Suspense } from 'react';
export default function dynamic(load, options = {}) {
  const Lazy = lazy(async () => {
    const c = await load();
    return { default: c.default ?? c };
  });
  const Loading = options.loading;
  return (props) => (
    <Suspense fallback={Loading ? <Loading /> : null}>
      <Lazy {...props} />
    </Suspense>
  );
}
