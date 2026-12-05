import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:immobilier/core/theme.dart';
import 'package:immobilier/models/property_models.dart';
import 'package:immobilier/providers/auth_providers.dart';
import 'package:immobilier/providers/favorite_providers.dart';
import 'package:immobilier/screens/favorites/favorites_screen.dart';
import 'package:immobilier/services/favorite_service.dart';

void main() {
  testWidgets('compares saved homes using their marketplace details', (
    tester,
  ) async {
    await _pumpFavorites(
      tester,
      _FakeFavoriteService([
        _property(
          id: 'home-one',
          title: 'Sunny apartment',
          price: 180000,
          rooms: 3,
          city: 'Tunis',
        ),
        _property(
          id: 'home-two',
          title: 'Garden house',
          price: 240000,
          rooms: 4,
          city: 'La Marsa',
        ),
      ]),
    );

    expect(find.text('2 homes saved'), findsOneWidget);
    expect(find.text('180 000 DT'), findsOneWidget);

    await tester.tap(find.byTooltip('Compare saved homes'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Sunny apartment'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Garden house'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Garden house'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Compare homes'));
    await tester.pumpAndSettle();

    expect(
      find.text('Compare the details that matter to you.'),
      findsOneWidget,
    );
    expect(find.text('180 000 DT'), findsNWidgets(2));
    expect(find.text('240 000 DT'), findsNWidgets(2));
    expect(find.text('Bathrooms'), findsNWidgets(2));
  });

  testWidgets('offers an explore action when there are no saved homes', (
    tester,
  ) async {
    await _pumpFavorites(tester, _FakeFavoriteService(const []));

    expect(find.text('Your shortlist starts here'), findsOneWidget);
    expect(find.text('Explore homes'), findsOneWidget);
  });

  testWidgets('refreshes after a favorite is successfully added', (
    tester,
  ) async {
    final service = _FakeFavoriteService(<PropertyWithRelations>[]);
    final container = await _pumpFavorites(tester, service);
    final newHome = _property(
      id: 'new-home',
      title: 'Newly saved home',
      price: 210000,
      rooms: 2,
      city: 'Tunis',
    );

    service.properties.add(newHome);
    await container.read(favoritePropertyIdsProvider.notifier).add('new-home');
    await tester.pumpAndSettle();

    expect(find.text('Newly saved home'), findsOneWidget);
  });

  testWidgets('pulls to refresh from the empty state', (tester) async {
    final service = _FakeFavoriteService(<PropertyWithRelations>[]);
    await _pumpFavorites(tester, service);

    service.properties.add(
      _property(
        id: 'new-home',
        title: 'Found after refresh',
        price: 210000,
        rooms: 2,
        city: 'Tunis',
      ),
    );
    await tester.drag(find.byType(ListView).first, const Offset(0, 350));
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    await tester.pumpAndSettle();

    expect(find.text('Found after refresh'), findsOneWidget);
  });
}

Future<ProviderContainer> _pumpFavorites(
  WidgetTester tester,
  FavoriteService favoriteService,
) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);

  final container = ProviderContainer(
    overrides: [
      sessionProvider.overrideWithValue(null),
      favoriteServiceProvider.overrideWithValue(favoriteService),
    ],
  );
  addTearDown(container.dispose);

  await tester.pumpWidget(
    UncontrolledProviderScope(
      container: container,
      child: MaterialApp(theme: AppTheme.light, home: const FavoritesScreen()),
    ),
  );
  await tester.pumpAndSettle();
  return container;
}

PropertyWithRelations _property({
  required String id,
  required String title,
  required double price,
  required int rooms,
  required String city,
}) {
  return PropertyWithRelations(
    id: id,
    ownerId: 'owner-$id',
    title: title,
    listingType: 'sale',
    propertyType: 'apartment',
    price: price,
    rooms: rooms,
    bathrooms: 1,
    city: city,
    status: 'active',
    createdAt: '2026-01-01T10:00:00Z',
    updatedAt: '2026-01-02T10:00:00Z',
    propertyImages: const [],
  );
}

class _FakeFavoriteService implements FavoriteService {
  _FakeFavoriteService(this.properties);

  final List<PropertyWithRelations> properties;

  @override
  Future<List<PropertyWithRelations>> getFavoriteProperties() async =>
      properties;

  @override
  Future<Set<String>> getFavoritePropertyIds() async =>
      properties.map((property) => property.id).toSet();

  @override
  Future<void> addFavorite(String propertyId) async {}

  @override
  Future<void> removeFavorite(String propertyId) async {}
}
