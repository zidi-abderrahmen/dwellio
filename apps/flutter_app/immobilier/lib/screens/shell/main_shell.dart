import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/router.dart';
import '../../core/theme.dart';
import '../../providers/auth_providers.dart';
import '../../providers/notification_providers.dart';
import 'notification_banner_listener.dart';

const _activeNavigationColor = Color(0xFF176B52);
const _activeNavigationContainer = Color(0xFFE8F3EE);

@immutable
class _TabItem {
  const _TabItem({
    required this.icon,
    required this.selectedIcon,
    required this.label,
    required this.route,
  });

  final IconData icon;
  final IconData selectedIcon;
  final String label;
  final String route;
}

const List<_TabItem> _tabItems = [
  _TabItem(
    icon: Icons.search_rounded,
    selectedIcon: Icons.search_rounded,
    label: 'Discover',
    route: AppRoutes.home,
  ),
  _TabItem(
    icon: Icons.favorite_border_rounded,
    selectedIcon: Icons.favorite_rounded,
    label: 'Saved',
    route: AppRoutes.favorites,
  ),
  _TabItem(
    icon: Icons.add_rounded,
    selectedIcon: Icons.add_rounded,
    label: 'List',
    route: AppRoutes.add,
  ),
  _TabItem(
    icon: Icons.chat_bubble_outline_rounded,
    selectedIcon: Icons.chat_bubble_rounded,
    label: 'Inbox',
    route: AppRoutes.chats,
  ),
  _TabItem(
    icon: Icons.person_outline_rounded,
    selectedIcon: Icons.person_rounded,
    label: 'Profile',
    route: AppRoutes.profile,
  ),
];

class MainShell extends ConsumerWidget {
  const MainShell({super.key, required this.navigationShell});

  final StatefulNavigationShell navigationShell;

  void _onTabSelected(BuildContext context, WidgetRef ref, int index) {
    final item = _tabItems[index];
    final loggedIn = ref.read(sessionProvider) != null;

    if (!loggedIn && AppRoutes.protectedPaths.contains(item.route)) {
      context.push(AppRoutes.loginLocation(from: item.route));
      return;
    }

    navigationShell.goBranch(
      index,
      initialLocation: index == navigationShell.currentIndex,
    );
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final userId = ref.watch(sessionProvider)?.user.id;
    final feed = userId == null
        ? null
        : ref.watch(notificationFeedProvider(userId));

    return Scaffold(
      backgroundColor: AppColors.background,
      body: Stack(
        children: [
          navigationShell,
          if (feed != null)
            NotificationBannerListener(
              key: ValueKey(userId),
              notifications: feed.stream,
              onOpen: () {
                if (context.mounted) context.push(AppRoutes.notifications);
              },
            ),
        ],
      ),
      bottomNavigationBar: _MarketplaceNavigationBar(
        selectedIndex: navigationShell.currentIndex,
        onSelected: (index) => _onTabSelected(context, ref, index),
        unreadCountNotifier: feed?.unreadCount,
      ),
    );
  }
}

class _MarketplaceNavigationBar extends StatelessWidget {
  const _MarketplaceNavigationBar({
    required this.selectedIndex,
    required this.onSelected,
    this.unreadCountNotifier,
  });

  final int selectedIndex;
  final ValueChanged<int> onSelected;
  final ValueListenable<int>? unreadCountNotifier;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: AppColors.surface,
      child: Container(
        decoration: const BoxDecoration(
          border: Border(top: BorderSide(color: AppColors.outlineVariant)),
        ),
        child: SafeArea(
          top: false,
          child: NavigationBarTheme(
            data: NavigationBarThemeData(
              iconTheme: WidgetStateProperty.resolveWith((states) {
                final isSelected = states.contains(WidgetState.selected);
                return IconThemeData(
                  color: isSelected
                      ? _activeNavigationColor
                      : AppColors.secondary,
                );
              }),
            ),
            child: NavigationBar(
              height: 76,
              selectedIndex: selectedIndex,
              onDestinationSelected: onSelected,
              backgroundColor: AppColors.surface,
              elevation: 0,
              indicatorColor: _activeNavigationContainer,
              labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
              labelTextStyle: WidgetStateProperty.resolveWith((states) {
                final isSelected = states.contains(WidgetState.selected);
                return TextStyle(
                  fontSize: 11,
                  fontWeight: isSelected ? FontWeight.w600 : FontWeight.w500,
                  color: isSelected
                      ? _activeNavigationColor
                      : AppColors.secondary,
                );
              }),
              destinations: [
                for (var index = 0; index < _tabItems.length; index++)
                  _buildDestination(index),
              ],
            ),
          ),
        ),
      ),
    );
  }

  NavigationDestination _buildDestination(int index) {
    final item = _tabItems[index];
    if (index == 2) {
      return NavigationDestination(
        icon: _ListDestinationIcon(isSelected: false),
        selectedIcon: _ListDestinationIcon(isSelected: true),
        label: item.label,
      );
    }
    if (index == 3) {
      return NavigationDestination(
        icon: _InboxDestinationIcon(
          icon: item.icon,
          unreadCountNotifier: unreadCountNotifier,
        ),
        selectedIcon: _InboxDestinationIcon(
          icon: item.selectedIcon,
          unreadCountNotifier: unreadCountNotifier,
        ),
        label: item.label,
      );
    }
    return NavigationDestination(
      icon: Icon(item.icon),
      selectedIcon: Icon(item.selectedIcon),
      label: item.label,
    );
  }
}

class _ListDestinationIcon extends StatelessWidget {
  const _ListDestinationIcon({required this.isSelected});

  final bool isSelected;

  @override
  Widget build(BuildContext context) {
    return AnimatedContainer(
      duration: const Duration(milliseconds: 180),
      width: 34,
      height: 34,
      decoration: BoxDecoration(
        color: isSelected
            ? _activeNavigationContainer
            : AppColors.surfaceVariant,
        shape: BoxShape.circle,
      ),
      child: Icon(
        Icons.add_rounded,
        size: 22,
        color: isSelected ? _activeNavigationColor : AppColors.secondary,
      ),
    );
  }
}

class _InboxDestinationIcon extends StatelessWidget {
  const _InboxDestinationIcon({
    required this.icon,
    required this.unreadCountNotifier,
  });

  final IconData icon;
  final ValueListenable<int>? unreadCountNotifier;

  @override
  Widget build(BuildContext context) {
    final notifier = unreadCountNotifier;
    if (notifier == null) return Icon(icon);

    return ValueListenableBuilder<int>(
      valueListenable: notifier,
      builder: (context, count, _) {
        return Stack(
          clipBehavior: Clip.none,
          children: [
            Icon(icon),
            if (count > 0)
              Positioned(
                top: -7,
                right: -10,
                child: _NotificationBadge(count: count),
              ),
          ],
        );
      },
    );
  }
}

class _NotificationBadge extends StatelessWidget {
  const _NotificationBadge({required this.count});

  final int count;

  @override
  Widget build(BuildContext context) {
    final label = count > 99 ? '99+' : count.toString();
    return Semantics(
      label: '$label unread notifications',
      liveRegion: true,
      child: Container(
        constraints: const BoxConstraints(minWidth: 18, minHeight: 18),
        padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 2),
        decoration: BoxDecoration(
          color: AppColors.error,
          borderRadius: BorderRadius.circular(10),
          border: Border.all(color: AppColors.surface, width: 1.5),
        ),
        child: Center(
          child: Text(
            label,
            style: const TextStyle(
              fontSize: 9,
              fontWeight: FontWeight.w700,
              color: Colors.white,
              height: 1,
            ),
          ),
        ),
      ),
    );
  }
}
