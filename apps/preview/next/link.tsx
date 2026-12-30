import { url } from './navigation';
export default function Link({
  prefetch,
  replace,
  scroll,
  legacyBehavior,
  passHref,
  href,
  onNavigate,
  ...props
}) {
  const target =
    typeof href === 'string' ? href : href.pathname + '?' + new URLSearchParams(href.query);
  return <a {...props} data-replace={replace || undefined} href={url(target)} />;
}
