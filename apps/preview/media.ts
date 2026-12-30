import { eq } from 'drizzle-orm';
import { db } from './database';
import { assets } from '../api/src/db/schema';
import { toAssetDto } from '../api/src/common/asset-refs';
import { mediaUrl, saveFile, StorageService } from './services';
import { notFound, badRequest } from '../api/src/common/errors';
import { renderCropPreview } from '@/components/admin/fields/crop-utils';

export async function media(path, method, query, body, principal) {
  const [, , id, action] = path.split('/');
  const dto = (row) => ({
    ...toAssetDto(row, mediaUrl),
    originalUrl: mediaUrl(row.originalKey),
    canEdit: true,
  });
  if (!id && method === 'GET') {
    const { kind, purpose, status, mine, search = '', page = 1, pageSize = 24 } = query;
    const all = (await db.select().from(assets))
      .reverse()
      .filter(
        (a) =>
          (!kind || a.kind === kind) &&
          (!purpose || a.purpose === purpose) &&
          (!status || a.status === status) &&
          (mine !== 'true' || a.createdBy === principal.id) &&
          [a.originalFilename, a.alt, a.caption, a.credit]
            .join(' ')
            .toLowerCase()
            .includes(search.toLowerCase()),
      );
    return {
      items: all.slice((page - 1) * pageSize, page * pageSize).map(dto),
      total: all.length,
      page: +page,
      pageSize: +pageSize,
    };
  }
  const where = id ? eq(assets.id, id) : undefined;
  let row = id ? (await db.select().from(assets).where(where))[0] : null;
  if (id && !row) throw notFound();
  if (method === 'GET') return action === 'original' ? fetch(mediaUrl(row.originalKey)) : dto(row);
  if (method === 'DELETE') {
    await db.delete(assets).where(where);
    await new StorageService().deleteKeys([row.originalKey, row.originalKey + '.crop']);
    return { ok: true };
  }
  const { file, alt, caption, credit, purpose } = body;
  const parse = (v) => (typeof v === 'string' ? JSON.parse(v) : v);
  const crop = parse(body.crop),
    adjust = parse(body.adjust);
  if (!row) {
    if (
      !file ||
      !/^(image\/(jpeg|png|webp|avif|gif)|audio\/|video\/|application\/pdf)/.test(file.type)
    )
      throw badRequest('Choose an image, PDF, audio or video file.');
    const key = 'uploads/' + crypto.randomUUID();
    const kind = file.type.split('/')[0] === 'application' ? 'document' : file.type.split('/')[0];
    await saveFile(key, file);
    row = {
      kind,
      purpose,
      mime: file.type,
      status: 'ready',
      originalFilename: file.name,
      originalKey: key,
      sizeBytes: file.size,
      createdBy: principal.id,
      variants: kind === 'video' ? { mp4: key } : {},
    };
    if (kind === 'image') {
      const image = await createImageBitmap(file);
      row.width = image.width;
      row.height = image.height;
      image.close();
      row.variants = { webp: { [row.width]: key } };
    }
  }
  const values = { alt, caption, credit, crop, adjust, updatedAt: new Date() };
  if (crop && row.kind === 'image') {
    const key = row.originalKey + '.crop';
    const result = await renderCropPreview(mediaUrl(row.originalKey), crop, adjust || {}, 2000);
    if (result) {
      await saveFile(key, await (await fetch(result)).blob());
      URL.revokeObjectURL(result);
      Object.assign(values, {
        width: Math.round(crop.width),
        height: Math.round(crop.height),
        variants: { webp: { [crop.width]: key } },
      });
    }
  }
  const result = id
    ? await db.update(assets).set(values).where(where).returning()
    : await db
        .insert(assets)
        .values({ ...row, ...values })
        .returning();
  return dto(result[0]);
}
