import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:immobilier/models/property_models.dart';
import 'package:immobilier/screens/property/my_listings_screen.dart';
import 'package:immobilier/services/property_service.dart';

void main() {
  testWidgets('shows the signed-in user listings and their statuses', (
    tester,
  ) async {
    final properties = [
      _property(id: 'active-property', title: 'Sunny apartment'),
      _property(
        id: 'hidden-property',
        title: 'Quiet house',
        listingType: 'rent',
        status: 'hidden',
      ),
    ];

    await tester.pumpWidget(
      MaterialApp(
        home: MyListingsScreen(
          loadProperties: () async => properties,
          loadListingMetrics: () async => {
            'active-property': const PropertyListingMetrics(
              saves: 3,
              conversations: 1,
            ),
          },
          currentUserId: 'authenticated-user',
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Sunny apartment'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Quiet house'),
      300,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Quiet house'), findsOneWidget);
    expect(find.text('Live'), findsOneWidget);
    expect(find.text('Hidden'), findsOneWidget);
    expect(find.text('For sale'), findsOneWidget);
    expect(find.text('For rent'), findsOneWidget);
    await tester.ensureVisible(find.text('Live 1'));
    await tester.pumpAndSettle();
    expect(find.text('3 Saves'), findsOneWidget);
    expect(find.text('1 Chat'), findsOneWidget);

    await tester.tap(find.text('Live 1'));
    await tester.pumpAndSettle();
    expect(find.text('Sunny apartment'), findsOneWidget);
    expect(find.text('Quiet house'), findsNothing);

    await tester.tap(find.text('All 2'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'Quiet');
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(
      find.text('Quiet house'),
      300,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Quiet house'), findsOneWidget);
    expect(find.text('Sunny apartment'), findsNothing);
  });

  testWidgets('shows an empty state when the user has no listings', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: MyListingsScreen(
          loadProperties: () async => [],
          loadListingMetrics: () async => {},
          currentUserId: 'authenticated-user',
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(
      find.text('You have not published any properties yet.'),
      findsOneWidget,
    );
    expect(find.text('Publish a property'), findsOneWidget);
  });

  testWidgets('shows a retryable error state when loading fails', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: MyListingsScreen(
          loadProperties: () async => throw Exception('Network unavailable'),
          loadListingMetrics: () async => {},
          currentUserId: 'authenticated-user',
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(
      find.text(
        'Unable to load your properties. Please check your connection and try again.',
      ),
      findsOneWidget,
    );
    expect(find.text('Try again'), findsOneWidget);
  });

  testWidgets('keeps listings visible when performance metrics fail', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: MyListingsScreen(
          loadProperties: () async => [
            _property(id: 'available-property', title: 'Available home'),
          ],
          loadListingMetrics: () async =>
              throw const PropertyQueryFailure('Metrics unavailable'),
          currentUserId: 'authenticated-user',
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Your portfolio'), findsOneWidget);
    expect(find.text('Performance data could not be loaded.'), findsNothing);
    expect(find.textContaining('Metrics unavailable'), findsOneWidget);
    expect(find.text('0 Saves'), findsNothing);
    expect(find.text('0 Chats'), findsNothing);
  });

  testWidgets('requires confirmation before deleting an owned property', (
    tester,
  ) async {
    final properties = [_property(id: 'owned-property', title: 'My property')];
    var deletionCount = 0;

    await tester.pumpWidget(
      MaterialApp(
        home: MyListingsScreen(
          loadProperties: () async => properties,
          loadListingMetrics: () async => {},
          deleteProperty: (id) async {
            deletionCount++;
            properties.removeWhere((property) => property.id == id);
          },
          currentUserId: 'authenticated-user',
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.ensureVisible(find.byTooltip('Listing actions'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Listing actions'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Delete'));
    await tester.pumpAndSettle();
    expect(
      find.text('Do you really want to permanently delete "My property"?'),
      findsOneWidget,
    );

    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(deletionCount, 0);
    expect(find.text('My property'), findsOneWidget);

    await tester.ensureVisible(find.byTooltip('Listing actions'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Listing actions'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Delete'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Delete'));
    await tester.pumpAndSettle();

    expect(deletionCount, 1);
    expect(find.text('Property deleted successfully.'), findsOneWidget);
    expect(find.text('My property'), findsNothing);
  });

  testWidgets('hides delete action for another user property', (tester) async {
    final property = _property(
      id: 'another-users-property',
      title: 'Not mine',
      ownerId: 'different-user',
    );

    await tester.pumpWidget(
      MaterialApp(
        home: MyListingsScreen(
          loadProperties: () async => [property],
          loadListingMetrics: () async => {},
          deleteProperty: (id) async {},
          currentUserId: 'authenticated-user',
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Not mine'), findsOneWidget);
    expect(find.byTooltip('Listing actions'), findsNothing);
  });

  testWidgets('shows a loading indicator while deletion is in progress', (
    tester,
  ) async {
    final properties = [_property(id: 'owned-property', title: 'My property')];
    final deletion = Completer<void>();

    await tester.pumpWidget(
      MaterialApp(
        home: MyListingsScreen(
          loadProperties: () async => properties,
          loadListingMetrics: () async => {},
          deleteProperty: (id) async {
            await deletion.future;
            properties.removeWhere((property) => property.id == id);
          },
          currentUserId: 'authenticated-user',
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.ensureVisible(find.byTooltip('Listing actions'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Listing actions'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Delete'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Delete'));
    await tester.pump();

    expect(find.byType(CircularProgressIndicator), findsOneWidget);

    deletion.complete();
    await tester.pumpAndSettle();
    expect(find.text('My property'), findsNothing);
  });

  testWidgets('refreshes after database deletion when storage cleanup fails', (
    tester,
  ) async {
    final property = _property(id: 'owned-property', title: 'My property');
    var deletionAttempted = false;
    var loadCount = 0;

    await tester.pumpWidget(
      MaterialApp(
        home: MyListingsScreen(
          loadProperties: () async {
            loadCount++;
            return deletionAttempted ? [] : [property];
          },
          loadListingMetrics: () async => {},
          deleteProperty: (id) async {
            deletionAttempted = true;
            throw const PropertyDeletionFailure(
              'The property was deleted, but some photos could not be removed from storage.',
              propertyDeleted: true,
            );
          },
          currentUserId: 'authenticated-user',
        ),
      ),
    );
    await tester.pumpAndSettle();

    await tester.ensureVisible(find.byTooltip('Listing actions'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Listing actions'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Delete'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Delete'));
    await tester.pumpAndSettle();

    expect(loadCount, 2);
    expect(find.text('My property'), findsNothing);
    expect(
      find.text(
        'The property was deleted, but some photos could not be removed from storage.',
      ),
      findsOneWidget,
    );
  });
}

PropertyWithRelations _property({
  required String id,
  required String title,
  String ownerId = 'authenticated-user',
  String listingType = 'sale',
  String status = 'active',
}) {
  return PropertyWithRelations(
    id: id,
    ownerId: ownerId,
    title: title,
    listingType: listingType,
    propertyType: 'apartment',
    price: 180000,
    city: 'Tunis',
    status: status,
    createdAt: '2026-11-12T10:00:00Z',
    updatedAt: '2026-11-12T10:00:00Z',
    propertyImages: const [],
  );
}
