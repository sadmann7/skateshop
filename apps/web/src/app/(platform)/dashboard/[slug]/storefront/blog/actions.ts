"use server";

import { deletePost, getOwnerPost, savePost } from "@skateshop/db/posts";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { UTApi } from "uploadthing/server";

import { cacheTags } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";
import {
  parsePostForm,
  type PostFormErrors,
  postTranslationField,
} from "@/lib/post-form";
import { isProductId } from "@/lib/product-id";
import { verifySectionImageUpload } from "@/lib/section-image-proof";
import { requireStoreAccess } from "@/lib/store-access";
import { getUploadImageOrigin } from "@/lib/upload-origin";

export interface PostFormState {
  errors?: PostFormErrors;
  savedAt?: number;
  createdId?: string;
}

function scheduleFileDelete(key: string | null | undefined) {
  if (!key) return;
  after(async () => {
    try {
      await new UTApi().deleteFiles([key]);
    } catch {
      // Storage cleanup runs after the database change has succeeded.
    }
  });
}

export async function savePostAction(
  storeSlug: string,
  postId: string | null,
  _previous: PostFormState,
  formData: FormData,
): Promise<PostFormState> {
  if (postId !== null && !isProductId(postId)) {
    return { errors: { form: "That post doesn't exist." } };
  }

  const store = await requireStoreAccess(storeSlug, "storefront");
  const parsed = parsePostForm(formData, {
    locale: store.defaultLocale,
    translationLocales: store.locales.filter(
      (item) => item !== store.defaultLocale,
    ),
    imageOrigin: getUploadImageOrigin(),
  });
  if (!parsed.post) return { errors: parsed.errors };

  const db = await getDb();
  const existing = postId
    ? await getOwnerPost(db, store.id, postId, store.defaultLocale)
    : undefined;
  if (postId && !existing) {
    return {
      errors: {
        form: "This post was removed. Go back to Blog to write a new one.",
      },
    };
  }

  const { coverImageProof, ...post } = parsed.post;
  const isStoredCover =
    existing?.coverImageUrl === post.coverImageUrl &&
    existing?.coverImageKey === post.coverImageKey;
  if (
    post.coverImageUrl &&
    !isStoredCover &&
    (!post.coverImageKey ||
      !verifySectionImageUpload(
        store.id,
        post.coverImageUrl,
        post.coverImageKey,
        coverImageProof,
      ))
  ) {
    return {
      errors: {
        coverImageUrl: "The cover image couldn't be verified. Upload it again.",
      },
    };
  }

  const result = await savePost(db, store.id, postId, post);
  if (result.error === "slug-taken") {
    const field = result.locale
      ? postTranslationField(result.locale, "slug")
      : "slug";
    return { errors: { [field]: "Another post already uses this URL." } };
  }
  if (result.error === "invalid-cover") {
    return { errors: { coverImageUrl: "Upload the cover image again." } };
  }
  if (result.error === "missing-date") {
    return { errors: { publishedAt: "Choose when the post goes live." } };
  }
  if (result.error) {
    return {
      errors: {
        form: "This post was removed. Go back to Blog to write a new one.",
      },
    };
  }

  if (!isStoredCover) scheduleFileDelete(existing?.coverImageKey);
  revalidatePath(`/dashboard/${storeSlug}/storefront/blog`, "layout");
  updateTag(cacheTags.store(store.id));
  return {
    savedAt: Date.now(),
    ...(postId === null ? { createdId: result.postId } : {}),
  };
}

export async function deletePostAction(storeSlug: string, postId: string) {
  if (!isProductId(postId)) return;
  const store = await requireStoreAccess(storeSlug, "storefront");
  const db = await getDb();
  const existing = await getOwnerPost(
    db,
    store.id,
    postId,
    store.defaultLocale,
  );
  if (existing && (await deletePost(db, store.id, postId))) {
    scheduleFileDelete(existing.coverImageKey);
  }
  revalidatePath(`/dashboard/${storeSlug}/storefront/blog`, "layout");
  updateTag(cacheTags.store(store.id));
  redirect(`/dashboard/${storeSlug}/storefront/blog`);
}
