import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/router.dart';
import '../../core/theme.dart';
import '../../models/property_models.dart';
import '../../services/property_service.dart';

class MyListingsScreen extends StatefulWidget {
  const MyListingsScreen({
    super.key,
    this.loadProperties,
    this.loadListingMetrics,
    this.deleteProperty,
    this.currentUserId,
  });

  final Future<List<PropertyWithRelations>> Function()? loadProperties;
  final Future<Map<String, PropertyListingMetrics>> Function()?
  loadListingMetrics;
  final Future<void> Function(String propertyId)? deleteProperty;
  final String? currentUserId;

  @override
  State<MyListingsScreen> createState() => _MyListingsScreenState();
}

class _MyListingsScreenState extends State<MyListingsScreen> {
  late final PropertyService _propertyService = PropertyService();
  late final Future<List<PropertyWithRelations>> Function() _loadMyProperties;
  late final Future<Map<String, PropertyListingMetrics>> Function()
  _loadMyListingMetrics;
  late final Future<void> Function(String propertyId) _deleteProperty;
  late final String? _currentUserId;
  final _searchController = TextEditingController();

  List<PropertyWithRelations> _properties = [];
  Map<String, PropertyListingMetrics> _listingMetrics = {};
  bool _loading = true;
  bool _metricsLoading = false;
  String? _loadError;
  String? _metricsError;
  String? _deletingPropertyId;
  String _selectedStatus = 'all';
  String? _listingTypeFilter;
  String _searchQuery = '';
  _ListingSort _sort = _ListingSort.recentlyUpdated;

  @override
  void initState() {
    super.initState();
    _loadMyProperties =
        widget.loadProperties ?? () => _propertyService.getMyProperties();
    _loadMyListingMetrics =
        widget.loadListingMetrics ??
        () => _propertyService.getMyListingMetrics();
    _deleteProperty =
        widget.deleteProperty ??
        (propertyId) => _propertyService.deleteProperty(propertyId);
    _currentUserId =
        widget.currentUserId ?? Supabase.instance.client.auth.currentUser?.id;
    _loadProperties();
  }

  Future<void> _loadProperties() async {
    setState(() {
      _loading = true;
      _loadError = null;
    });

    try {
      final properties = await _loadMyProperties();
      if (!mounted) return;
      setState(() {
        _properties = properties;
      });
      await _loadListingMetrics();
    } on PropertyQueryFailure catch (error) {
      if (!mounted) return;
      setState(() {
        _loadError = error.message;
      });
    } catch (error) {
      debugPrint('Failed to load user properties: $error');
      if (!mounted) return;
      setState(() {
        _loadError = 'Unable to load your properties. Please check your connection and try again.';
      });
    } finally {
      if (mounted) {
        setState(() => _loading = false);
      }
    }
  }

  Future<void> _loadListingMetrics() async {
    if (!mounted) return;
    setState(() {
      _metricsLoading = true;
      _metricsError = null;
    });

    try {
      final metrics = await _loadMyListingMetrics();
      if (!mounted) return;
      setState(() => _listingMetrics = metrics);
    } on PropertyQueryFailure catch (error) {
      if (!mounted) return;
      setState(() => _metricsError = error.message);
    } catch (error) {
      debugPrint('Failed to load listing performance: $error');
      if (!mounted) return;
      setState(() {
        _metricsError =
            'Performance data could not be loaded. Please try again.';
      });
    } finally {
      if (mounted) {
        setState(() => _metricsLoading = false);
      }
    }
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _confirmDelete(PropertyWithRelations property) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Delete property?'),
        content: Text(
          'Do you really want to permanently delete "${property.title}"?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: const Text('Delete'),
          ),
        ],
      ),
    );

    if (confirmed != true || !mounted) return;

    setState(() => _deletingPropertyId = property.id);
    try {
      await _deleteProperty(property.id);
      if (!mounted) return;
      _showMessage('Property deleted successfully.');
      await _loadProperties();
    } on PropertyDeletionFailure catch (error) {
      if (mounted) {
        _showMessage(error.message);
        if (error.propertyDeleted) {
          await _loadProperties();
        }
      }
    } catch (error) {
      debugPrint('Failed to delete property ${property.id}: $error');
      if (mounted) {
        _showMessage('Unable to delete this property. Please try again.');
      }
    } finally {
      if (mounted) {
        setState(() => _deletingPropertyId = null);
      }
    }
  }

  Future<void> _editProperty(PropertyWithRelations property) async {
    final updated = await context.push<bool>(
      AppRoutes.editPropertyLocation(property.id),
    );
    if (updated == true && mounted) {
      await _loadProperties();
    }
  }

  void _showMessage(String message) {
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.background,
      appBar: AppBar(
        backgroundColor: AppColors.background,
        surfaceTintColor: Colors.transparent,
        foregroundColor: AppColors.onSurface,
        elevation: 0,
        scrolledUnderElevation: 0,
        title: const Text(
          'My listings',
          style: TextStyle(
            fontFamily: AppFontConfig.fontFamily,
            fontSize: 22,
            fontWeight: FontWeight.w500,
            height: 28 / 22,
            color: AppColors.onBackground,
          ),
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 12),
            child: FilledButton.icon(
              onPressed: () => context.push(AppRoutes.add),
              icon: const Icon(Icons.add, size: 20),
              label: const Text('Add property'),
              style: FilledButton.styleFrom(
                minimumSize: const Size(0, 44),
                padding: const EdgeInsets.symmetric(horizontal: 12),
              ),
            ),
          ),
        ],
      ),
      body: SafeArea(child: _buildBody()),
    );
  }

  Widget _buildBody() {
    if (_loading) {
      return const Center(
        child: CircularProgressIndicator(color: AppColors.primary),
      );
    }

    if (_loadError != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.error_outline, size: 40, color: AppColors.error),
              const SizedBox(height: 12),
              Text(_loadError!, textAlign: TextAlign.center),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: _loadProperties,
                child: const Text('Try again'),
              ),
            ],
          ),
        ),
      );
    }

    if (_properties.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(
                Icons.home_work_outlined,
                size: 48,
                color: AppColors.placeholder,
              ),
              const SizedBox(height: 16),
              const Text(
                'You have not published any properties yet.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontFamily: AppFontConfig.fontFamily,
                  fontSize: 16,
                  color: AppColors.onBackground,
                ),
              ),
              const SizedBox(height: 16),
              FilledButton.icon(
                onPressed: () => context.push(AppRoutes.add),
                icon: const Icon(Icons.add),
                label: const Text('Publish a property'),
              ),
            ],
          ),
        ),
      );
    }

    final visibleProperties = _visibleProperties;
    return RefreshIndicator(
      onRefresh: _loadProperties,
      color: AppColors.primary,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
        children: [
          _PortfolioOverview(properties: _properties),
          const SizedBox(height: 20),
          _PerformanceOverview(
            properties: _properties,
            metrics: _listingMetrics,
            loading: _metricsLoading,
            error: _metricsError,
            onRetry: _loadListingMetrics,
          ),
          const SizedBox(height: 24),
          TextField(
            controller: _searchController,
            onChanged: (value) => setState(() => _searchQuery = value.trim()),
            textInputAction: TextInputAction.search,
            decoration: InputDecoration(
              hintText: 'Search by property or location',
              prefixIcon: const Icon(Icons.search),
              suffixIcon: _searchQuery.isEmpty
                  ? null
                  : IconButton(
                      tooltip: 'Clear search',
                      onPressed: () {
                        _searchController.clear();
                        setState(() => _searchQuery = '');
                      },
                      icon: const Icon(Icons.close),
                    ),
            ),
          ),
          const SizedBox(height: 12),
          _StatusFilters(
            selectedStatus: _selectedStatus,
            properties: _properties,
            onSelected: (status) => setState(() => _selectedStatus = status),
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              OutlinedButton.icon(
                onPressed: _showFilters,
                icon: const Icon(Icons.tune, size: 18),
                label: Text(
                  _listingTypeFilter == null ? 'Filter' : 'Filter · 1',
                ),
                style: OutlinedButton.styleFrom(
                  minimumSize: const Size(0, 42),
                  padding: const EdgeInsets.symmetric(horizontal: 12),
                ),
              ),
              const Spacer(),
              PopupMenuButton<_ListingSort>(
                tooltip: 'Sort listings',
                initialValue: _sort,
                onSelected: (sort) => setState(() => _sort = sort),
                itemBuilder: (context) => _ListingSort.values
                    .map(
                      (sort) =>
                          PopupMenuItem(value: sort, child: Text(sort.label)),
                    )
                    .toList(),
                child: Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 10,
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(Icons.sort, size: 18),
                      const SizedBox(width: 6),
                      Text(
                        _sort.label,
                        style: const TextStyle(
                          color: AppColors.primary,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      const Icon(Icons.arrow_drop_down),
                    ],
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          if (visibleProperties.isEmpty)
            _NoMatchingListings(
              onClear: () {
                _searchController.clear();
                setState(() {
                  _searchQuery = '';
                  _selectedStatus = 'all';
                  _listingTypeFilter = null;
                });
              },
            )
          else
            ...visibleProperties.map((property) {
              return Padding(
                padding: const EdgeInsets.only(bottom: 14),
                child: _MyListingCard(
                  property: property,
                  metrics: _metricsError == null
                      ? _listingMetrics[property.id]
                      : null,
                  canManage: property.ownerId == _currentUserId,
                  deleting: _deletingPropertyId == property.id,
                  onEdit: () => _editProperty(property),
                  onDelete: () => _confirmDelete(property),
                  onTap: () => context.push(
                    AppRoutes.propertyDetailsLocation(property.id),
                  ),
                ),
              );
            }),
        ],
      ),
    );
  }

  List<PropertyWithRelations> get _visibleProperties {
    final query = _searchQuery.toLowerCase();
    final properties = _properties.where((property) {
      final matchesStatus =
          _selectedStatus == 'all' || property.status == _selectedStatus;
      final matchesListingType =
          _listingTypeFilter == null ||
          property.listingType == _listingTypeFilter;
      final searchText = [
        property.title,
        property.city,
        property.address ?? '',
      ].join(' ').toLowerCase();
      return matchesStatus &&
          matchesListingType &&
          (query.isEmpty || searchText.contains(query));
    }).toList();

    properties.sort((first, second) {
      return switch (_sort) {
        _ListingSort.recentlyUpdated => _dateOf(
          second.updatedAt,
        ).compareTo(_dateOf(first.updatedAt)),
        _ListingSort.priceLowToHigh => first.price.compareTo(second.price),
        _ListingSort.priceHighToLow => second.price.compareTo(first.price),
        _ListingSort.mostSaves =>
          (_listingMetrics[second.id]?.saves ?? 0).compareTo(
            _listingMetrics[first.id]?.saves ?? 0,
          ),
        _ListingSort.mostConversations =>
          (_listingMetrics[second.id]?.conversations ?? 0).compareTo(
            _listingMetrics[first.id]?.conversations ?? 0,
          ),
      };
    });
    return properties;
  }

  DateTime _dateOf(String value) =>
      DateTime.tryParse(value)?.toLocal() ??
      DateTime.fromMillisecondsSinceEpoch(0);

  Future<void> _showFilters() async {
    var selectedListingType = _listingTypeFilter;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (sheetContext) => StatefulBuilder(
        builder: (context, setSheetState) => SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Center(
                  child: Container(
                    width: 36,
                    height: 4,
                    decoration: BoxDecoration(
                      color: AppColors.outline,
                      borderRadius: BorderRadius.circular(4),
                    ),
                  ),
                ),
                const SizedBox(height: 20),
                Text(
                  'Filter listings',
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                const SizedBox(height: 20),
                Text(
                  'Listing type',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  children:
                      [
                        ('All', null),
                        ('For sale', 'sale'),
                        ('For rent', 'rent'),
                      ].map((option) {
                        final (label, value) = option;
                        return ChoiceChip(
                          label: Text(label),
                          selected: selectedListingType == value,
                          onSelected: (_) =>
                              setSheetState(() => selectedListingType = value),
                        );
                      }).toList(),
                ),
                const SizedBox(height: 24),
                Row(
                  children: [
                    TextButton(
                      onPressed: () =>
                          setSheetState(() => selectedListingType = null),
                      child: const Text('Clear'),
                    ),
                    const Spacer(),
                    FilledButton(
                      onPressed: () {
                        setState(
                          () => _listingTypeFilter = selectedListingType,
                        );
                        Navigator.of(sheetContext).pop();
                      },
                      child: const Text('Show listings'),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _PortfolioOverview extends StatelessWidget {
  const _PortfolioOverview({required this.properties});

  final List<PropertyWithRelations> properties;

  @override
  Widget build(BuildContext context) {
    final liveCount = properties
        .where((property) => property.status == 'active')
        .length;
    final inactiveCount = properties.length - liveCount;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Your portfolio',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 14),
            Row(
              children: [
                _PortfolioMetric(
                  label: 'Total listings',
                  value: properties.length,
                ),
                _PortfolioMetric(label: 'Live', value: liveCount, accent: true),
                _PortfolioMetric(label: 'Inactive', value: inactiveCount),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _PortfolioMetric extends StatelessWidget {
  const _PortfolioMetric({
    required this.label,
    required this.value,
    this.accent = false,
  });

  final String label;
  final int value;
  final bool accent;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            '$value',
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
              color: accent ? AppColors.success : AppColors.onBackground,
            ),
          ),
          const SizedBox(height: 2),
          Text(label, style: Theme.of(context).textTheme.bodySmall),
        ],
      ),
    );
  }
}

class _PerformanceOverview extends StatelessWidget {
  const _PerformanceOverview({
    required this.properties,
    required this.metrics,
    required this.loading,
    required this.error,
    required this.onRetry,
  });

  final List<PropertyWithRelations> properties;
  final Map<String, PropertyListingMetrics> metrics;
  final bool loading;
  final String? error;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final propertyIds = properties.map((property) => property.id).toSet();
    final listedMetrics = metrics.entries
        .where((entry) => propertyIds.contains(entry.key))
        .map((entry) => entry.value);
    final saves = listedMetrics.fold<int>(
      0,
      (total, item) => total + item.saves,
    );
    final conversations = listedMetrics.fold<int>(
      0,
      (total, item) => total + item.conversations,
    );

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(
                  child: Text(
                    'Marketplace activity',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                ),
                Text('All time', style: Theme.of(context).textTheme.bodySmall),
              ],
            ),
            const SizedBox(height: 14),
            Row(
              children: [
                const _PerformanceMetric(
                  label: 'Views',
                  value: '—',
                  detail: 'Not tracked',
                  icon: Icons.visibility_outlined,
                ),
                _PerformanceMetric(
                  label: 'Saves',
                  value: loading
                      ? '…'
                      : error == null
                      ? '$saves'
                      : '—',
                  detail: 'Save activity',
                  icon: Icons.favorite_border,
                ),
                _PerformanceMetric(
                  label: 'Chats',
                  value: loading
                      ? '…'
                      : error == null
                      ? '$conversations'
                      : '—',
                  detail: 'Conversations',
                  icon: Icons.chat_bubble_outline,
                ),
              ],
            ),
            if (error != null) ...[
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: Text(
                      error!,
                      style: Theme.of(context).textTheme.bodySmall
                          ?.copyWith(color: AppColors.error),
                    ),
                  ),
                  TextButton(onPressed: onRetry, child: const Text('Retry')),
                ],
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _PerformanceMetric extends StatelessWidget {
  const _PerformanceMetric({
    required this.label,
    required this.value,
    required this.detail,
    required this.icon,
  });

  final String label;
  final String value;
  final String detail;
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Semantics(
        label: '$label: $value. $detail',
        child: ExcludeSemantics(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(icon, size: 18, color: AppColors.secondary),
              const SizedBox(height: 6),
              Text(
                value,
                style: Theme.of(context).textTheme.titleLarge
                    ?.copyWith(color: AppColors.primary),
              ),
              Text(label, style: Theme.of(context).textTheme.labelMedium),
              Text(
                detail,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: Theme.of(context).textTheme.bodySmall
                    ?.copyWith(color: AppColors.secondary),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _StatusFilters extends StatelessWidget {
  const _StatusFilters({
    required this.selectedStatus,
    required this.properties,
    required this.onSelected,
  });

  final String selectedStatus;
  final List<PropertyWithRelations> properties;
  final ValueChanged<String> onSelected;

  @override
  Widget build(BuildContext context) {
    const statuses = [
      ('all', 'All'),
      ('active', 'Live'),
      ('hidden', 'Hidden'),
      ('sold', 'Sold'),
      ('rented', 'Rented'),
    ];

    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        children: statuses.map((status) {
          final (value, label) = status;
          final count = value == 'all'
              ? properties.length
              : properties.where((property) => property.status == value).length;
          return Padding(
            padding: const EdgeInsets.only(right: 8),
            child: FilterChip(
              label: Text('$label $count'),
              selected: selectedStatus == value,
              onSelected: (_) => onSelected(value),
              showCheckmark: false,
              selectedColor: AppColors.primary,
              labelStyle: TextStyle(
                color: selectedStatus == value
                    ? AppColors.onPrimary
                    : AppColors.onBackground,
                fontWeight: FontWeight.w500,
              ),
              side: BorderSide(
                color: selectedStatus == value
                    ? AppColors.primary
                    : AppColors.outlineVariant,
              ),
              backgroundColor: AppColors.surface,
            ),
          );
        }).toList(),
      ),
    );
  }
}

class _NoMatchingListings extends StatelessWidget {
  const _NoMatchingListings({required this.onClear});

  final VoidCallback onClear;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 44, horizontal: 20),
      child: Column(
        children: [
          const Icon(
            Icons.search_off_rounded,
            size: 42,
            color: AppColors.placeholder,
          ),
          const SizedBox(height: 12),
          Text(
            'No listings match these filters.',
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: 8),
          TextButton(onPressed: onClear, child: const Text('Clear filters')),
        ],
      ),
    );
  }
}

enum _ListingSort {
  recentlyUpdated('Recently updated'),
  priceLowToHigh('Price: low to high'),
  priceHighToLow('Price: high to low'),
  mostSaves('Most saves'),
  mostConversations('Most chats');

  const _ListingSort(this.label);

  final String label;
}

class _MyListingCard extends StatelessWidget {
  const _MyListingCard({
    required this.property,
    required this.metrics,
    required this.canManage,
    required this.deleting,
    required this.onEdit,
    required this.onDelete,
    required this.onTap,
  });

  final PropertyWithRelations property;
  final PropertyListingMetrics? metrics;
  final bool canManage;
  final bool deleting;
  final VoidCallback onEdit;
  final VoidCallback onDelete;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final imageUrl = property.propertyImages.isEmpty
        ? null
        : property.propertyImages.first.imageUrl;

    return Card(
      margin: EdgeInsets.zero,
      clipBehavior: Clip.antiAlias,
      color: AppColors.surface,
      child: Column(
        children: [
          InkWell(
            onTap: onTap,
            child: Row(
              children: [
                SizedBox(
                  width: 128,
                  height: 156,
                  child: imageUrl == null
                      ? _imagePlaceholder()
                      : Image.network(
                          imageUrl,
                          fit: BoxFit.cover,
                          errorBuilder: (context, error, stackTrace) =>
                              _imagePlaceholder(),
                        ),
                ),
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.all(12),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Wrap(
                          spacing: 6,
                          runSpacing: 4,
                          children: [
                            _StatusChip(status: property.status),
                            _ListingTypeChip(listingType: property.listingType),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Text(
                          property.title,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontFamily: AppFontConfig.fontFamily,
                            fontSize: 16,
                            fontWeight: FontWeight.w500,
                            color: AppColors.onBackground,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '${_formatPrice(property.price)}'
                          '${property.listingType == 'rent' ? ' / month' : ''}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontFamily: AppFontConfig.fontFamily,
                            fontSize: 16,
                            fontWeight: FontWeight.w500,
                            color: AppColors.primary,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '${property.city} · ${_propertyTypeLabel(property.propertyType)}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontFamily: AppFontConfig.fontFamily,
                            fontSize: 14,
                            color: AppColors.secondary,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                if (canManage)
                  Padding(
                    padding: const EdgeInsets.only(right: 4),
                    child: deleting
                        ? const SizedBox(
                            width: 48,
                            height: 48,
                            child: Padding(
                              padding: EdgeInsets.all(14),
                              child: CircularProgressIndicator(strokeWidth: 2),
                            ),
                          )
                        : PopupMenuButton<_ListingAction>(
                            tooltip: 'Listing actions',
                            onSelected: (action) {
                              switch (action) {
                                case _ListingAction.edit:
                                  onEdit();
                                  break;
                                case _ListingAction.delete:
                                  onDelete();
                                  break;
                              }
                            },
                            itemBuilder: (context) => const [
                              PopupMenuItem(
                                value: _ListingAction.edit,
                                child: Text('Edit'),
                              ),
                              PopupMenuItem(
                                value: _ListingAction.delete,
                                child: Text('Delete'),
                              ),
                            ],
                            icon: const Icon(
                              Icons.more_vert,
                              color: AppColors.secondary,
                            ),
                          ),
                  )
                else
                  const Padding(
                    padding: EdgeInsets.only(right: 12),
                    child: Icon(
                      Icons.chevron_right,
                      color: AppColors.secondary,
                    ),
                  ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 0, 12, 14),
            child: Row(
              children: [
                _ListingMetric(
                  label: 'Views',
                  value: '—',
                  icon: Icons.visibility_outlined,
                  tooltip: 'View tracking is not available yet',
                ),
                _ListingMetric(
                  label: 'Saves',
                  value: metrics == null ? '—' : '${metrics!.saves}',
                  icon: Icons.favorite_border,
                  tooltip: 'All-time save activity',
                ),
                _ListingMetric(
                  label: 'Chats',
                  value: metrics == null ? '—' : '${metrics!.conversations}',
                  icon: Icons.chat_bubble_outline,
                  tooltip: 'Buyer conversations',
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _imagePlaceholder() {
    return ColoredBox(
      color: AppColors.outlineVariant,
      child: const Center(
        child: Icon(Icons.home_filled, size: 36, color: AppColors.placeholder),
      ),
    );
  }

  String _propertyTypeLabel(String propertyType) => switch (propertyType) {
    'apartment' => 'Apartment',
    'house' => 'House',
    'villa' => 'Villa',
    'land' => 'Land',
    'office' => 'Office',
    'shop' => 'Shop',
    _ => propertyType,
  };

  String _formatPrice(double price) {
    final parts = price.toStringAsFixed(2).split('.');
    final integerPart = parts.first.replaceAllMapped(
      RegExp(r'\B(?=(\d{3})+(?!\d))'),
      (_) => '\u202F',
    );
    final decimalPart = parts.last.replaceFirst(RegExp(r'0+$'), '');

    return '$integerPart${decimalPart.isEmpty ? '' : ',$decimalPart'} DT';
  }
}

class _ListingMetric extends StatelessWidget {
  const _ListingMetric({
    required this.label,
    required this.value,
    required this.icon,
    required this.tooltip,
  });

  final String label;
  final String value;
  final IconData icon;
  final String tooltip;

  @override
  Widget build(BuildContext context) {
    final displayLabel = value == '1'
        ? switch (label) {
            'Saves' => 'Save',
            'Chats' => 'Chat',
            _ => label,
          }
        : label;

    return Expanded(
      child: Tooltip(
        message: tooltip,
        child: Semantics(
          label: '$displayLabel: $value. $tooltip',
          child: ExcludeSemantics(
            child: Row(
              children: [
                Icon(icon, size: 16, color: AppColors.secondary),
                const SizedBox(width: 6),
                Flexible(
                  child: Text(
                    '$value $displayLabel',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      fontWeight: FontWeight.w600,
                      color: AppColors.onBackground,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

enum _ListingAction { edit, delete }

class _StatusChip extends StatelessWidget {
  const _StatusChip({required this.status});

  final String status;

  @override
  Widget build(BuildContext context) {
    final (label, color) = switch (status) {
      'active' => ('Live', AppColors.success),
      'sold' => ('Sold', AppColors.secondary),
      'rented' => ('Rented', AppColors.secondary),
      'hidden' => ('Hidden', AppColors.placeholder),
      _ => (status, AppColors.secondary),
    };

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: TextStyle(
          fontFamily: AppFontConfig.fontFamily,
          fontSize: 12,
          fontWeight: FontWeight.w500,
          color: color,
        ),
      ),
    );
  }
}

class _ListingTypeChip extends StatelessWidget {
  const _ListingTypeChip({required this.listingType});

  final String listingType;

  @override
  Widget build(BuildContext context) {
    final label = switch (listingType) {
      'sale' => 'For sale',
      'rent' => 'For rent',
      _ => listingType,
    };

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: AppColors.surfaceVariant,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: const TextStyle(
          fontFamily: AppFontConfig.fontFamily,
          fontSize: 12,
          fontWeight: FontWeight.w500,
          color: AppColors.secondary,
        ),
      ),
    );
  }
}
