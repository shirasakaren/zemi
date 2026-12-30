export default function Image({
  fill,
  priority,
  unoptimized,
  quality,
  placeholder,
  blurDataURL,
  loader,
  style,
  src,
  ...rest
}) {
  return (
    <img
      {...rest}
      loading={priority ? 'eager' : rest.loading}
      src={src?.src ?? src}
      style={{
        ...(fill ? { position: 'absolute', inset: 0, width: '100%', height: '100%' } : {}),
        ...style,
      }}
    />
  );
}
