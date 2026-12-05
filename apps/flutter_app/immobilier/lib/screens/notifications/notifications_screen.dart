import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/app_routes.dart';
import '../../core/theme.dart';
import '../../models/app_notification.dart';
import '../../providers/auth_providers.dart';
import '../../providers/notification_providers.dart';

final _uuidPattern = RegExp(
  r'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$',
);

enum _NotificationFilter {
  all('All'),
  messages('Messages'),
  listings('Listings'),
  updates('Updates');

  const _NotificationFilter(this.label);

  final String label;
}

class NotificationsScreen extends ConsumerStatefulWidget {
  const NotificationsScreen({super.key});

  @override
  ConsumerState<NotificationsScreen> createState() =>
      _NotificationsScreenState();
}

class _NotificationsScreenState extends ConsumerState<NotificationsScreen> {
  final Set<String> _openingNotificationIds = {};
  final Set<String> _locallyReadNotificationIds = {};
  _NotificationFilter _selectedFilter = _NotificationFilter.all;
  bool _markingAllAsRead = false;

  @override
  Widget build(BuildContext context) {
    final userId = ref.watch(sessionProvider)?.user.id;
    final feedProvider = userId == null
        ? null
        : notificationFeedProvider(userId);
    final feed = feedProvider == null ? null : ref.watch(feedProvider);

    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        title: const Text('Notifications'),
        backgroundColor: AppColors.background,
        surfaceTintColor: Colors.transparent,
      ),
      body: feed == null
          ? _buildErrorState(
              context,
              'Please sign in to view your notifications.',
              null,
            )
          : StreamBuilder<List<Map<String, dynamic>>>(
              stream: feed.stream,
              builder: (context, snapshot) {
                if (snapshot.hasError) {
                  return _buildErrorState(
                    context,
                    snapshot.error!,
                    () => ref.invalidate(feedProvider!),
                  );
                }
                if (!snapshot.hasData) return _buildLoadingState();

                final notifications =
                    snapshot.data!.map(AppNotification.fromJson).toList()
                      ..sort((first, second) {
                        return second.createdAt.compareTo(first.createdAt);
                      });
                return _buildFeed(context, notifications, feed);
              },
            ),
    );
  }

  Widget _buildFeed(
    BuildContext context,
    List<AppNotification> notifications,
    NotificationFeed feed,
  ) {
    final unreadCount = notifications.where(_isUnread).length;
    final filtered = notifications
        .where(_matchesSelectedFilter)
        .toList(growable: false);

    if (notifications.isEmpty) return _buildEmptyState(context);

    final urgent = filtered
        .where((item) => _isUnread(item) && item.type == 'new_message')
        .toList(growable: false);
    final urgentIds = urgent.map((item) => item.id).toSet();
    final regular = filtered
        .where((item) => !urgentIds.contains(item.id))
        .toList(growable: false);
    final entries = <_FeedEntry>[];

    if (urgent.isNotEmpty) {
      entries.add(const _FeedEntry.section('Needs attention'));
      entries.addAll(urgent.map(_FeedEntry.notification));
    }

    DateTime? previousDate;
    for (final notification in regular) {
      final date = notification.createdAt.toLocal();
      if (previousDate == null || !_sameDay(previousDate, date)) {
        entries.add(_FeedEntry.section(_dateGroupLabel(context, date)));
        previousDate = date;
      }
      entries.add(_FeedEntry.notification(notification));
    }

    return Column(
      children: [
        _buildSummary(context, notifications, unreadCount, feed),
        _buildFilters(context),
        if (filtered.isEmpty)
          Expanded(child: _buildFilteredEmptyState(context))
        else
          Expanded(
            child: ListView.builder(
              padding: const EdgeInsets.fromLTRB(20, 4, 20, 28),
              itemCount: entries.length,
              itemBuilder: (context, index) {
                final entry = entries[index];
                if (entry.sectionTitle != null) {
                  return _buildSectionHeader(context, entry.sectionTitle!);
                }
                return _buildNotificationCard(
                  context,
                  entry.notification!,
                  feed,
                );
              },
            ),
          ),
      ],
    );
  }

  Widget _buildSummary(
    BuildContext context,
    List<AppNotification> notifications,
    int unreadCount,
    NotificationFeed feed,
  ) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(24, 4, 16, 8),
      child: Row(
        children: [
          Expanded(
            child: Semantics(
              liveRegion: true,
              child: Text(
                '$unreadCount unread · ${notifications.length} total',
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  color: AppColors.secondary,
                  fontWeight: FontWeight.w500,
                ),
              ),
            ),
          ),
          if (unreadCount > 0)
            TextButton(
              onPressed: _markingAllAsRead
                  ? null
                  : () => _markAllAsRead(
                      notifications: notifications,
                      feed: feed,
                    ),
              child: _markingAllAsRead
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Text('Mark all as read'),
            ),
        ],
      ),
    );
  }

  Widget _buildFilters(BuildContext context) {
    return SizedBox(
      height: 54,
      child: ListView(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 4),
        children: [
          for (final filter in _NotificationFilter.values)
            Padding(
              padding: const EdgeInsetsDirectional.only(end: 8),
              child: ChoiceChip(
                label: Text(filter.label),
                selected: _selectedFilter == filter,
                onSelected: (_) => setState(() => _selectedFilter = filter),
                showCheckmark: false,
                selectedColor: AppColors.primary,
                backgroundColor: AppColors.surface,
                side: BorderSide(
                  color: _selectedFilter == filter
                      ? AppColors.primary
                      : AppColors.outlineVariant,
                ),
                labelStyle: Theme.of(context).textTheme.labelLarge?.copyWith(
                  color: _selectedFilter == filter
                      ? AppColors.onPrimary
                      : AppColors.onSurface,
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildSectionHeader(BuildContext context, String title) {
    return Padding(
      padding: const EdgeInsets.fromLTRB(4, 18, 4, 10),
      child: Text(
        title,
        style: Theme.of(context).textTheme.labelLarge
            ?.copyWith(color: AppColors.secondary, letterSpacing: 0.3),
      ),
    );
  }

  Widget _buildNotificationCard(
    BuildContext context,
    AppNotification notification,
    NotificationFeed feed,
  ) {
    final unread = _isUnread(notification);
    final opening = _openingNotificationIds.contains(notification.id);
    final isMessage = notification.type == 'new_message';
    final icon = switch (notification.type) {
      'new_message' => Icons.chat_bubble_outline_rounded,
      'favorite_added' => Icons.favorite_border_rounded,
      _ => Icons.notifications_none_rounded,
    };
    final iconColor = switch (notification.type) {
      'new_message' => AppColors.primary,
      'favorite_added' => AppColors.favorite,
      _ => AppColors.secondary,
    };
    final category = switch (notification.type) {
      'new_message' => 'MESSAGE',
      'favorite_added' => 'LISTING ACTIVITY',
      _ => 'UPDATE',
    };
    final actionLabel = switch (notification.type) {
      'new_message' => 'Open message',
      'favorite_added' => 'View listing',
      _ => 'View update',
    };

    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Material(
        color: unread ? const Color(0xFFFFFFFF) : const Color(0xFFFAFBFC),
        borderRadius: BorderRadius.circular(20),
        child: InkWell(
          borderRadius: BorderRadius.circular(20),
          onTap: opening ? null : () => _openNotification(notification, feed),
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 180),
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(20),
              border: Border.all(
                color: unread
                    ? AppColors.primary.withValues(alpha: 0.2)
                    : AppColors.outlineVariant,
              ),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 44,
                  height: 44,
                  decoration: BoxDecoration(
                    color: iconColor.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(15),
                  ),
                  child: Icon(icon, color: iconColor, size: 22),
                ),
                const SizedBox(width: 13),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              category,
                              style: Theme.of(context).textTheme.labelSmall
                                  ?.copyWith(
                                    color: AppColors.secondary,
                                    fontWeight: FontWeight.w700,
                                    letterSpacing: 0.45,
                                  ),
                            ),
                          ),
                          if (unread)
                            Semantics(
                              label: 'Unread',
                              child: Container(
                                width: 9,
                                height: 9,
                                decoration: const BoxDecoration(
                                  color: AppColors.accent,
                                  shape: BoxShape.circle,
                                ),
                              ),
                            ),
                          if (unread)
                            PopupMenuButton<String>(
                              tooltip: 'Notification options',
                              padding: EdgeInsets.zero,
                              constraints: const BoxConstraints(
                                minWidth: 48,
                                minHeight: 48,
                              ),
                              icon: const Icon(
                                Icons.more_horiz_rounded,
                                color: AppColors.secondary,
                              ),
                              onSelected: (action) {
                                if (action == 'read') {
                                  _markAsRead(notification, feed);
                                }
                              },
                              itemBuilder: (context) => const [
                                PopupMenuItem(
                                  value: 'read',
                                  child: Text('Mark as read'),
                                ),
                              ],
                            ),
                        ],
                      ),
                      if (unread && isMessage) ...[
                        const SizedBox(height: 7),
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 9,
                            vertical: 4,
                          ),
                          decoration: BoxDecoration(
                            color: const Color(0xFFFFF3DB),
                            borderRadius: BorderRadius.circular(20),
                          ),
                          child: Text(
                            'NEEDS ATTENTION',
                            style: Theme.of(context).textTheme.labelSmall
                                ?.copyWith(
                                  color: const Color(0xFF805400),
                                  fontWeight: FontWeight.w700,
                                  letterSpacing: 0.35,
                                ),
                          ),
                        ),
                      ],
                      const SizedBox(height: 7),
                      Text(
                        notification.title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: Theme.of(context).textTheme.titleSmall?.copyWith(
                          fontWeight: unread
                              ? FontWeight.w700
                              : FontWeight.w500,
                          color: AppColors.onSurface,
                        ),
                      ),
                      if (notification.body != null &&
                          notification.body!.trim().isNotEmpty) ...[
                        const SizedBox(height: 5),
                        Text(
                          notification.body!,
                          maxLines: 3,
                          overflow: TextOverflow.ellipsis,
                          style: Theme.of(context).textTheme.bodyMedium
                              ?.copyWith(
                                color: AppColors.secondary,
                                height: 1.4,
                              ),
                        ),
                      ],
                      const SizedBox(height: 10),
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              _formatCreatedAt(context, notification.createdAt),
                              style: Theme.of(context).textTheme.bodySmall
                                  ?.copyWith(color: AppColors.secondary),
                            ),
                          ),
                          if (opening)
                            const SizedBox(
                              width: 16,
                              height: 16,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: AppColors.primary,
                              ),
                            )
                          else
                            Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Text(
                                  actionLabel,
                                  style: Theme.of(context).textTheme.labelLarge
                                      ?.copyWith(color: AppColors.primary),
                                ),
                                const SizedBox(width: 4),
                                const Icon(
                                  Icons.arrow_forward_rounded,
                                  size: 16,
                                  color: AppColors.primary,
                                ),
                              ],
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  bool _matchesSelectedFilter(AppNotification notification) {
    return switch (_selectedFilter) {
      _NotificationFilter.all => true,
      _NotificationFilter.messages => notification.type == 'new_message',
      _NotificationFilter.listings => notification.type == 'favorite_added',
      _NotificationFilter.updates =>
        notification.type != 'new_message' &&
            notification.type != 'favorite_added',
    };
  }

  bool _isUnread(AppNotification notification) {
    return !notification.isRead &&
        !_locallyReadNotificationIds.contains(notification.id);
  }

  Future<void> _markAsRead(
    AppNotification notification,
    NotificationFeed feed,
  ) async {
    try {
      await ref.read(notificationServiceProvider).markAsRead(notification.id);
      if (!mounted) return;
      setState(() => _locallyReadNotificationIds.add(notification.id));
      feed.markAsReadLocally(notification.id);
    } catch (error) {
      if (!mounted) return;
      _showActionError('Unable to mark this notification as read: $error');
    }
  }

  Future<void> _markAllAsRead({
    required List<AppNotification> notifications,
    required NotificationFeed feed,
  }) async {
    setState(() => _markingAllAsRead = true);
    try {
      for (final notification in notifications.where(_isUnread)) {
        await ref.read(notificationServiceProvider).markAsRead(notification.id);
        if (!mounted) return;
        setState(() => _locallyReadNotificationIds.add(notification.id));
        feed.markAsReadLocally(notification.id);
      }
    } catch (error) {
      if (!mounted) return;
      _showActionError(
        'Some notifications could not be marked as read: $error',
      );
    } finally {
      if (mounted) setState(() => _markingAllAsRead = false);
    }
  }

  Future<void> _openNotification(
    AppNotification notification,
    NotificationFeed feed,
  ) async {
    final destination = _notificationDestination(notification);
    if (destination == null) {
      _showOpenError(
        'This notification is missing valid destination information.',
      );
      return;
    }
    if (!_openingNotificationIds.add(notification.id)) return;

    setState(() {});
    try {
      await ref.read(notificationServiceProvider).markAsRead(notification.id);
      if (!mounted) return;

      setState(() => _locallyReadNotificationIds.add(notification.id));
      feed.markAsReadLocally(notification.id);
      context.push(destination);
    } catch (error) {
      if (!mounted) return;
      _showOpenError('Unable to mark this notification as read: $error');
    } finally {
      if (mounted) {
        setState(() => _openingNotificationIds.remove(notification.id));
      }
    }
  }

  String? _notificationDestination(AppNotification notification) {
    switch (notification.type) {
      case 'new_message':
        final chatId = _validUuid(notification.data['chat_id']);
        return chatId == null ? null : AppRoutes.chatLocation(chatId);
      case 'favorite_added':
        final propertyId = _validUuid(notification.data['property_id']);
        return propertyId == null
            ? null
            : AppRoutes.propertyDetailsLocation(propertyId);
      default:
        return null;
    }
  }

  String? _validUuid(dynamic value) {
    if (value is! String) return null;
    final id = value.trim();
    return _uuidPattern.hasMatch(id) ? id : null;
  }

  void _showOpenError(String message) {
    _showActionError(message);
  }

  void _showActionError(String message) {
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message)));
  }

  bool _sameDay(DateTime first, DateTime second) {
    return first.year == second.year &&
        first.month == second.month &&
        first.day == second.day;
  }

  String _dateGroupLabel(BuildContext context, DateTime date) {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final day = DateTime(date.year, date.month, date.day);
    if (day == today) return 'Today';
    if (day == today.subtract(const Duration(days: 1))) return 'Yesterday';
    return MaterialLocalizations.of(context).formatMediumDate(date);
  }

  String _formatCreatedAt(BuildContext context, DateTime timestamp) {
    final localTime = timestamp.toLocal();
    final difference = DateTime.now().difference(localTime);
    if (difference.inMinutes < 1 && difference.inSeconds >= 0) {
      return 'Just now';
    }
    if (difference.inMinutes < 60 && difference.inMinutes >= 1) {
      return '${difference.inMinutes} min ago';
    }
    if (_sameDay(localTime, DateTime.now())) {
      return MaterialLocalizations.of(context)
          .formatTimeOfDay(TimeOfDay.fromDateTime(localTime));
    }
    return MaterialLocalizations.of(context).formatShortDate(localTime);
  }

  Widget _buildLoadingState() {
    return ListView(
      key: const Key('notification-loading-state'),
      padding: const EdgeInsets.fromLTRB(20, 24, 20, 28),
      children: [
        const _LoadingBar(width: 120, height: 14),
        const SizedBox(height: 28),
        for (var index = 0; index < 4; index++) ...[
          Container(
            margin: const EdgeInsets.only(bottom: 12),
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: AppColors.outlineVariant),
            ),
            child: const Row(
              children: [
                _LoadingBar(width: 44, height: 44, circular: true),
                SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      _LoadingBar(width: 74, height: 10),
                      SizedBox(height: 10),
                      _LoadingBar(width: double.infinity, height: 14),
                      SizedBox(height: 8),
                      _LoadingBar(width: 180, height: 12),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      ],
    );
  }

  Widget _buildErrorState(
    BuildContext context,
    Object error,
    VoidCallback? onRetry,
  ) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            CircleAvatar(
              radius: 36,
              backgroundColor: AppColors.error.withValues(alpha: 0.08),
              child: const Icon(
                Icons.notifications_off_outlined,
                size: 34,
                color: AppColors.error,
              ),
            ),
            const SizedBox(height: 18),
            Text(
              'Notifications could not be loaded',
              style: Theme.of(context).textTheme.titleMedium
                  ?.copyWith(fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 8),
            Text(
              error.toString(),
              textAlign: TextAlign.center,
              style: const TextStyle(color: AppColors.secondary),
            ),
            const SizedBox(height: 20),
            if (onRetry != null)
              OutlinedButton.icon(
                onPressed: onRetry,
                icon: const Icon(Icons.refresh),
                label: const Text('Try again'),
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildEmptyState(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            CircleAvatar(
              radius: 42,
              backgroundColor: AppColors.primary.withValues(alpha: 0.1),
              child: const Icon(
                Icons.notifications_none_rounded,
                size: 38,
                color: AppColors.primary,
              ),
            ),
            const SizedBox(height: 20),
            Text(
              "You're all caught up",
              style: Theme.of(context).textTheme.titleLarge?.copyWith(
                fontWeight: FontWeight.w700,
                color: AppColors.onSurface,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              'Updates about messages and listings will show up here.',
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.bodyMedium
                  ?.copyWith(color: AppColors.secondary),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildFilteredEmptyState(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              Icons.inbox_outlined,
              size: 38,
              color: AppColors.secondary.withValues(alpha: 0.8),
            ),
            const SizedBox(height: 12),
            Text(
              'No ${_selectedFilter.label.toLowerCase()} notifications',
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.titleMedium?.copyWith(
                fontWeight: FontWeight.w600,
                color: AppColors.onSurface,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _FeedEntry {
  const _FeedEntry.section(this.sectionTitle) : notification = null;
  const _FeedEntry.notification(this.notification) : sectionTitle = null;

  final String? sectionTitle;
  final AppNotification? notification;
}

class _LoadingBar extends StatelessWidget {
  const _LoadingBar({
    required this.width,
    required this.height,
    this.circular = false,
  });

  final double width;
  final double height;
  final bool circular;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: width,
      height: height,
      child: DecoratedBox(
        decoration: BoxDecoration(
          color: AppColors.surfaceVariant,
          borderRadius: BorderRadius.circular(circular ? height / 2 : 8),
        ),
      ),
    );
  }
}
