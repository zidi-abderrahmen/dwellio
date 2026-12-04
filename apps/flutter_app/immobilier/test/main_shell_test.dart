import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:immobilier/core/app_routes.dart';
import 'package:immobilier/providers/auth_providers.dart';
import 'package:immobilier/screens/shell/main_shell.dart';

void main() {
  testWidgets('shows marketplace destinations and gates listing', (
    tester,
  ) async {
    final router = GoRouter(
      initialLocation: AppRoutes.home,
      routes: [
        GoRoute(
          path: AppRoutes.login,
          builder: (context, state) => const Scaffold(body: Text('Sign in')),
        ),
        StatefulShellRoute.indexedStack(
          builder: (context, state, navigationShell) =>
              MainShell(navigationShell: navigationShell),
          branches: [
            for (final route in AppRoutes.tabs)
              StatefulShellBranch(
                routes: [
                  GoRoute(
                    path: route,
                    builder: (context, state) => Scaffold(body: Text(route)),
                  ),
                ],
              ),
          ],
        ),
      ],
    );
    addTearDown(router.dispose);

    await tester.pumpWidget(
      ProviderScope(
        overrides: [sessionProvider.overrideWithValue(null)],
        child: MaterialApp.router(routerConfig: router),
      ),
    );
    await tester.pumpAndSettle();

    for (final label in ['Discover', 'Saved', 'List', 'Inbox', 'Profile']) {
      expect(find.text(label), findsOneWidget);
    }

    await tester.tap(find.text('List'));
    await tester.pumpAndSettle();

    expect(find.text('Sign in'), findsOneWidget);
  });
}
