import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:immobilier/core/theme.dart';
import 'package:immobilier/providers/auth_providers.dart';
import 'package:immobilier/providers/profile_providers.dart';
import 'package:immobilier/screens/profile/profile_screen.dart';
import 'package:immobilier/services/auth_service.dart';
import 'package:immobilier/services/profile_service.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

void main() {
  testWidgets(
    'shows account overview, verification, and marketplace activity',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final user = User(
        id: 'user-1',
        appMetadata: const {},
        userMetadata: const {},
        aud: 'authenticated',
        createdAt: '2025-01-02T00:00:00Z',
        email: 'alex@example.com',
        emailConfirmedAt: '2025-01-03T00:00:00Z',
        phone: '+15551234567',
        phoneConfirmedAt: '2025-01-04T00:00:00Z',
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authServiceProvider.overrideWithValue(_FakeAuthService(user)),
            profileServiceProvider.overrideWithValue(
              _FakeProfileService(
                const UserProfile(
                  id: 'user-1',
                  fullName: 'Alex Morgan',
                  phone: '+15550000000',
                  bio: 'Looking for a home near the coast.',
                ),
              ),
            ),
          ],
          child: MaterialApp(
            theme: AppTheme.light,
            home: const ProfileScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Alex Morgan'), findsOneWidget);
      expect(find.text('Email verified'), findsOneWidget);
      expect(find.text('Not verified'), findsOneWidget);
      expect(find.text('3 of 4'), findsOneWidget);
      expect(find.text('Trust & verification'), findsOneWidget);
      await tester.scrollUntilVisible(
        find.text('Saved homes'),
        240,
        scrollable: find.byType(Scrollable).first,
      );
      expect(find.text('Saved homes'), findsOneWidget);

      await tester.tap(find.byTooltip('Edit profile'));
      await tester.pumpAndSettle();

      expect(find.text('Edit profile'), findsOneWidget);
      expect(find.text('Save changes'), findsOneWidget);
    },
  );
}

class _FakeAuthService implements AuthService {
  _FakeAuthService(this.user);

  final User user;

  @override
  User get currentUser => user;

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _FakeProfileService implements ProfileService {
  _FakeProfileService(this.profile);

  final UserProfile profile;

  @override
  Future<UserProfile> getMyProfile() async => profile;

  @override
  Future<UserProfile> updateMyProfile({
    required String fullName,
    required String? phone,
    required String? avatarUrl,
    required String? bio,
  }) async {
    return UserProfile(
      id: profile.id,
      fullName: fullName,
      phone: phone,
      avatarUrl: avatarUrl,
      bio: bio,
    );
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}
