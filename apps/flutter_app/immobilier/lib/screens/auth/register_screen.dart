import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/router.dart';
import '../../core/theme.dart';
import '../../core/validators.dart';
import '../../providers/auth_providers.dart';
import '../../services/auth_service.dart';
import '../../widgets/auth_form_widgets.dart';

class RegisterScreen extends ConsumerStatefulWidget {
  const RegisterScreen({super.key, this.from});

  final String? from;

  @override
  ConsumerState<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends ConsumerState<RegisterScreen> {
  final _formKey = GlobalKey<FormState>();
  final _nameController = TextEditingController();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();

  bool _obscure = true;
  bool _loading = false;
  bool _confirmationSent = false;
  String? _errorMessage;

  @override
  void dispose() {
    _nameController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;

    FocusScope.of(context).unfocus();
    setState(() {
      _loading = true;
      _errorMessage = null;
    });

    try {
      final response = await ref
          .read(authServiceProvider)
          .signUp(
            fullName: _nameController.text,
            email: _emailController.text,
            password: _passwordController.text,
          );
      if (!mounted) return;

      TextInput.finishAutofillContext();
      if (response.session == null) {
        setState(() => _confirmationSent = true);
        return;
      }

      context.go(_returnLocation);
    } on AuthFailure catch (error) {
      if (!mounted) return;
      setState(() => _errorMessage = error.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _signInWithProvider(OAuthProvider provider) async {
    FocusScope.of(context).unfocus();
    setState(() {
      _loading = true;
      _errorMessage = null;
    });

    try {
      await ref.read(authServiceProvider).signInWithProvider(provider);
    } on AuthFailure catch (error) {
      if (!mounted) return;
      setState(() => _errorMessage = error.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _resendConfirmation() async {
    setState(() {
      _loading = true;
      _errorMessage = null;
    });

    try {
      await ref
          .read(authServiceProvider)
          .resendSignupConfirmation(_emailController.text);
      if (!mounted) return;

      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Confirmation email sent.')));
    } on AuthFailure catch (error) {
      if (!mounted) return;
      setState(() => _errorMessage = error.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _editEmail() {
    setState(() {
      _confirmationSent = false;
      _errorMessage = null;
    });
  }

  void _clearError() {
    if (_errorMessage != null) {
      setState(() => _errorMessage = null);
    }
  }

  String get _returnLocation {
    final destination = widget.from;
    return destination != null && AppRoutes.isProtectedLocation(destination)
        ? destination
        : AppRoutes.home;
  }

  @override
  Widget build(BuildContext context) {
    final showAppleSignIn =
        !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;

    return AuthScaffold(
      leading: IconButton(
        tooltip: 'Back to sign in',
        icon: const Icon(Icons.arrow_back_rounded),
        color: AppColors.onSurface,
        onPressed: _loading
            ? null
            : () => context.go(AppRoutes.loginLocation(from: widget.from)),
      ),
      child: _confirmationSent
          ? _buildConfirmationState()
          : _buildRegistrationForm(showAppleSignIn),
    );
  }

  Widget _buildRegistrationForm(bool showAppleSignIn) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const AuthHeader(
          title: 'Find your next home',
          subtitle: 'Save homes, contact owners, and organize your search.',
        ),
        const SizedBox(height: 28),
        if (showAppleSignIn) ...[
          _SocialSignInButton(
            label: 'Continue with Apple',
            mark: const Icon(Icons.phone_iphone_rounded, size: 21),
            onPressed: _loading
                ? null
                : () => _signInWithProvider(OAuthProvider.apple),
          ),
          const SizedBox(height: 12),
        ],
        _SocialSignInButton(
          label: 'Continue with Google',
          mark: const Text(
            'G',
            style: TextStyle(
              fontSize: 20,
              fontWeight: FontWeight.w700,
              color: Color(0xFF4285F4),
            ),
          ),
          onPressed: _loading
              ? null
              : () => _signInWithProvider(OAuthProvider.google),
        ),
        const SizedBox(height: 24),
        const _RegisterDivider(),
        const SizedBox(height: 20),
        Form(
          key: _formKey,
          child: AutofillGroup(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                TextFormField(
                  controller: _nameController,
                  textCapitalization: TextCapitalization.words,
                  textInputAction: TextInputAction.next,
                  autofillHints: const [AutofillHints.name],
                  onChanged: (_) => _clearError(),
                  decoration: authInputDecoration(
                    label: 'Full name',
                    icon: Icons.person_outline_rounded,
                  ),
                  validator: Validators.fullName,
                ),
                const SizedBox(height: 16),
                TextFormField(
                  controller: _emailController,
                  keyboardType: TextInputType.emailAddress,
                  textCapitalization: TextCapitalization.none,
                  textInputAction: TextInputAction.next,
                  autocorrect: false,
                  autofillHints: const [AutofillHints.email],
                  onChanged: (_) => _clearError(),
                  decoration: authInputDecoration(
                    label: 'Email address',
                    icon: Icons.mail_outline_rounded,
                  ),
                  validator: Validators.email,
                ),
                const SizedBox(height: 16),
                TextFormField(
                  controller: _passwordController,
                  obscureText: _obscure,
                  textInputAction: TextInputAction.done,
                  onFieldSubmitted: (_) => _submit(),
                  autofillHints: const [AutofillHints.newPassword],
                  onChanged: (_) => _clearError(),
                  decoration: authInputDecoration(
                    label: 'Password',
                    icon: Icons.lock_outline_rounded,
                    suffixIcon: IconButton(
                      tooltip: _obscure ? 'Show password' : 'Hide password',
                      icon: Icon(
                        _obscure
                            ? Icons.visibility_outlined
                            : Icons.visibility_off_outlined,
                      ),
                      onPressed: () => setState(() => _obscure = !_obscure),
                    ),
                  ),
                  validator: Validators.password,
                ),
                const SizedBox(height: 6),
                Padding(
                  padding: const EdgeInsets.only(left: 4),
                  child: Text(
                    'Use at least ${Validators.minPasswordLength} characters.',
                    style: Theme.of(context).textTheme.bodySmall
                        ?.copyWith(color: AppColors.secondary),
                  ),
                ),
                if (_errorMessage != null) ...[
                  const SizedBox(height: 16),
                  _RegisterErrorMessage(message: _errorMessage!),
                ],
                const SizedBox(height: 24),
                AuthSubmitButton(
                  label: 'Create account',
                  loading: _loading,
                  onPressed: _submit,
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 16),
        AuthSwitchPrompt(
          prompt: 'Already have an account?',
          actionLabel: 'Sign in',
          onPressed: _loading
              ? null
              : () => context.go(AppRoutes.loginLocation(from: widget.from)),
        ),
        const SizedBox(height: 4),
        TextButton(
          onPressed: _loading ? null : () => context.go(AppRoutes.home),
          child: const Text('Explore homes without an account'),
        ),
      ],
    );
  }

  Widget _buildConfirmationState() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const AuthHeader(
          title: 'Check your inbox',
          subtitle: 'Confirm your email to finish creating your account.',
        ),
        const SizedBox(height: 24),
        Text(
          _emailController.text.trim(),
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.titleMedium,
        ),
        const SizedBox(height: 8),
        Text(
          "If you don't see the message, check your spam folder.",
          textAlign: TextAlign.center,
          style: Theme.of(context).textTheme.bodyMedium
              ?.copyWith(color: AppColors.secondary),
        ),
        if (_errorMessage != null) ...[
          const SizedBox(height: 20),
          _RegisterErrorMessage(message: _errorMessage!),
        ],
        const SizedBox(height: 24),
        AuthSubmitButton(
          label: 'Resend confirmation email',
          loading: _loading,
          onPressed: _resendConfirmation,
        ),
        const SizedBox(height: 8),
        TextButton(
          onPressed: _loading ? null : _editEmail,
          child: const Text('Use a different email'),
        ),
        const SizedBox(height: 8),
        AuthSwitchPrompt(
          prompt: 'Already confirmed?',
          actionLabel: 'Sign in',
          onPressed: _loading
              ? null
              : () => context.go(AppRoutes.loginLocation(from: widget.from)),
        ),
      ],
    );
  }
}

class _SocialSignInButton extends StatelessWidget {
  const _SocialSignInButton({
    required this.label,
    required this.mark,
    required this.onPressed,
  });

  final String label;
  final Widget mark;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    return OutlinedButton(
      onPressed: onPressed,
      style: OutlinedButton.styleFrom(
        minimumSize: const Size.fromHeight(52),
        foregroundColor: AppColors.onSurface,
        backgroundColor: AppColors.surface,
        side: const BorderSide(color: AppColors.outline),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          SizedBox(width: 24, child: Center(child: mark)),
          const SizedBox(width: 10),
          Text(label),
        ],
      ),
    );
  }
}

class _RegisterDivider extends StatelessWidget {
  const _RegisterDivider();

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        const Expanded(child: Divider()),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14),
          child: Text(
            'or use email',
            style: Theme.of(context).textTheme.bodySmall
                ?.copyWith(color: AppColors.secondary),
          ),
        ),
        const Expanded(child: Divider()),
      ],
    );
  }
}

class _RegisterErrorMessage extends StatelessWidget {
  const _RegisterErrorMessage({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      liveRegion: true,
      child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: AppColors.error.withValues(alpha: 0.08),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: AppColors.error.withValues(alpha: 0.3)),
        ),
        child: Text(
          message,
          style: Theme.of(context).textTheme.bodySmall
              ?.copyWith(color: AppColors.error),
        ),
      ),
    );
  }
}
