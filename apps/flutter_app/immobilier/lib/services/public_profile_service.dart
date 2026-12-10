import 'package:supabase_flutter/supabase_flutter.dart';

/// Loads the non-sensitive profile fields exposed by `public.public_profiles`.
///
/// Only `id`, `full_name`, and `avatar_url` are selected; phone, bio, and any
/// other private profile column must never be requested here. Supplements are
/// best-effort: when the table is unavailable (for example before the security
/// migration is applied, or while browsing anonymously where the grant does not
/// apply), callers simply render without owner details.
Future<Map<String, Map<String, dynamic>>> fetchPublicProfiles(
  SupabaseClient client,
  Iterable<String> ids,
) async {
  final uniqueIds = ids
      .map((id) => id.trim())
      .where((id) => id.isNotEmpty)
      .toSet()
      .toList();

  if (uniqueIds.isEmpty) return const {};

  try {
    final rows = await client
        .from('public_profiles')
        .select('id, full_name, avatar_url')
        .inFilter('id', uniqueIds);

    return {
      for (final row in rows)
        row['id'] as String: Map<String, dynamic>.from(row),
    };
  } catch (_) {
    return const {};
  }
}
