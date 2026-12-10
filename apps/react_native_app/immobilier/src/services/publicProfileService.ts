import { supabase } from '../lib/supabase';
import type { OwnerProfile } from '../types/property';
import { toOwnerProfileMap } from '../utils/publicProfile';

const PUBLIC_PROFILE_COLUMNS = 'id, full_name, avatar_url';

/**
 * Loads public owner/participant information from `public.public_profiles`.
 *
 * `public_profiles` only exposes non-sensitive fields (id, full_name,
 * avatar_url) and is readable by authenticated users. It is supplementary
 * display data: if the table is unavailable (for example on a database that
 * has not applied the security migration, or for anonymous browsing, where
 * the grant does not apply), the caller still gets its primary data with a
 * null owner profile.
 */
export async function getPublicProfilesByIds(
  ids: readonly (string | null | undefined)[],
): Promise<Map<string, OwnerProfile>> {
  const uniqueIds = [
    ...new Set(
      ids.filter(
        (id): id is string => typeof id === 'string' && id.length > 0,
      ),
    ),
  ];

  if (uniqueIds.length === 0) return new Map();

  try {
    const { data, error } = await supabase
      .from('public_profiles')
      .select(PUBLIC_PROFILE_COLUMNS)
      .in('id', uniqueIds);

    if (error) {
      console.warn(
        'Unable to load public profiles:',
        error.message,
      );
      return new Map();
    }

    return toOwnerProfileMap(data ?? []);
  } catch (error) {
    console.warn(
      'Unable to load public profiles:',
      error instanceof Error ? error.message : error,
    );
    return new Map();
  }
}
