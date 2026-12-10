import 'package:flutter_test/flutter_test.dart';
import 'package:immobilier/models/property_models.dart';

void main() {
  group('OwnerProfile.fromJson', () {
    test('parses a public_profiles payload without private columns', () {
      final profile = OwnerProfile.fromJson({
        'id': 'owner-1',
        'full_name': 'Owner Name',
        'avatar_url': 'https://example.test/avatar.png',
        // Private columns must never be required, and are ignored if present.
        'phone': '+21600000000',
        'bio': 'private bio',
      });

      expect(profile.id, 'owner-1');
      expect(profile.fullName, 'Owner Name');
      expect(profile.avatarUrl, 'https://example.test/avatar.png');
    });

    test('accepts a row with only public fields', () {
      final profile = OwnerProfile.fromJson({'id': 'owner-1'});

      expect(profile.fullName, isNull);
      expect(profile.avatarUrl, isNull);
    });
  });

  group('PropertyWithRelations.fromJson', () {
    test('builds an owner from the public profile shape', () {
      final property = PropertyWithRelations.fromJson({
        'id': 'property-1',
        'owner_id': 'owner-1',
        'title': 'Sea view apartment',
        'description': null,
        'listing_type': 'sale',
        'property_type': 'apartment',
        'price': 250000,
        'surface_m2': 90,
        'rooms': 3,
        'bathrooms': 1,
        'city': 'Tunis',
        'address': null,
        'latitude': null,
        'longitude': null,
        'status': 'active',
        'created_at': '2026-12-05T12:00:00.000Z',
        'updated_at': '2026-12-05T12:00:00.000Z',
        'property_images': <dynamic>[],
        'profiles': {
          'id': 'owner-1',
          'full_name': 'Owner Name',
          'avatar_url': null,
        },
      });

      expect(property.ownerId, 'owner-1');
      expect(property.profiles?.id, 'owner-1');
      expect(property.profiles?.fullName, 'Owner Name');
    });
  });

  group('OwnerProfilePreview.fromJson', () {
    test('only exposes public display fields', () {
      final profile = OwnerProfilePreview.fromJson({
        'full_name': 'Owner Name',
        'avatar_url': null,
        'phone': '+21600000000',
      });

      expect(profile.fullName, 'Owner Name');
      expect(profile.avatarUrl, isNull);
    });
  });
}
