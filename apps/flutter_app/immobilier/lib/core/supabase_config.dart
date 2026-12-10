abstract final class SupabaseConfig {
  static String get url => _required(
        'SUPABASE_URL',
        String.fromEnvironment('SUPABASE_URL',
            defaultValue: 'https://example.supabase.co'),
      );
  static String get anonKey => _required(
        'SUPABASE_ANON_KEY',
        String.fromEnvironment('SUPABASE_ANON_KEY', defaultValue: ''),
      );
  static String get propertyImagesBucket => String.fromEnvironment(
        'SUPABASE_IMAGES_BUCKET',
        defaultValue: 'property-images',
      );

  static String _required(String name, String value) {
    if (value.isEmpty || value.startsWith('YOUR_') || value.startsWith('your_')) {
      throw StateError(
        'Set $name via --dart-define. See .env.example.',
      );
    }
    return value;
  }
}
