import React, { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { HelperText, TextInput } from 'react-native-paper';

import { Validators } from '../../core/validators';
import { getFriendlyAuthErrorMessage } from '../../core/auth-errors';
import { signUp } from '../../services/authService';
import { theme, spacing, radius } from '../../theme';

import {
  AuthCard,
  AuthHeader,
  AuthScaffold,
  AuthSubmitButton,
  AuthSwitchPrompt,
} from '../../components/auth/AuthFormWidgets';

const colors = theme.colors;

type FormErrors = {
  fullName?: string;
  email?: string;
  password?: string;
};

export default function RegisterScreen() {
  const router = useRouter();

  const params = useLocalSearchParams<{ from?: string | string[] }>();
  const from = Array.isArray(params.from) ? params.from[0] : params.from;

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [obscure, setObscure] = useState(true);

  const [loading, setLoading] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState('');
  const [errors, setErrors] = useState<FormErrors>({});

  const redirectTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const passwordMeetsLength =
    Array.from(password).length >= Validators.minPasswordLength;

  useEffect(() => {
    return () => {
      if (redirectTimeout.current !== null) {
        clearTimeout(redirectTimeout.current);
      }
    };
  }, []);

  const goToLogin = () => {
    router.replace({
      pathname: '/login' as never,
      params: from ? { from } : {},
    });
  };

  const clearError = (field: keyof FormErrors) => {
    setErrors(previous => ({
      ...previous,
      [field]: undefined,
    }));
  };

  const submit = async () => {
    const fullNameError = Validators.fullName(fullName.trim()) ?? undefined;
    const emailError = Validators.email(email.trim()) ?? undefined;
    const passwordError = Validators.password(password) ?? undefined;

    setErrors({
      fullName: fullNameError,
      email: emailError,
      password: passwordError,
    });

    if (fullNameError || emailError || passwordError) return;

    Keyboard.dismiss();
    setLoading(true);

    try {
      const { session } = await signUp(
        email.trim(),
        password,
        fullName.trim(),
      );

      if (session === null) {
        setSnackbarMessage(
          'Account created successfully! Please check your email to confirm your account.',
        );

        redirectTimeout.current = setTimeout(() => {
          goToLogin();
        }, 2500);
      }
    } catch (error) {
      setSnackbarMessage(getFriendlyAuthErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScaffold
      leadingIcon="arrow-left"
      onLeadingPress={goToLogin}
      leadingDisabled={loading}
      snackbarMessage={snackbarMessage}
      onDismissSnackbar={() => setSnackbarMessage('')}
    >
      <View style={styles.page}>
        <AuthHeader
          title="Make yourself at home."
          subtitle="Save homes and keep your search and conversations together."
        />

        <AuthCard>
          <View style={styles.form}>
            <View>
              <TextInput
                mode="outlined"
                label="Full name"
                placeholder="Your name"
                value={fullName}
                onChangeText={value => {
                  setFullName(value);
                  if (errors.fullName) clearError('fullName');
                }}
                autoCapitalize="words"
                autoComplete="name"
                textContentType="name"
                returnKeyType="next"
                error={Boolean(errors.fullName)}
                theme={theme}
                style={styles.input}
                outlineStyle={styles.inputOutline}
                accessibilityLabel="Full name"
                accessibilityHint="Enter your name"
              />
              <HelperText
                type="error"
                visible={Boolean(errors.fullName)}
                theme={theme}
              >
                {errors.fullName}
              </HelperText>
            </View>

            <View>
              <TextInput
                mode="outlined"
                label="Email address"
                placeholder="name@example.com"
                value={email}
                onChangeText={value => {
                  setEmail(value);
                  if (errors.email) clearError('email');
                }}
                keyboardType="email-address"
                textContentType="emailAddress"
                autoComplete="email"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                error={Boolean(errors.email)}
                theme={theme}
                style={styles.input}
                outlineStyle={styles.inputOutline}
                accessibilityLabel="Email address"
                accessibilityHint="Enter the email address for your account"
              />
              <HelperText
                type="error"
                visible={Boolean(errors.email)}
                theme={theme}
              >
                {errors.email}
              </HelperText>
            </View>

            <View>
              <TextInput
                mode="outlined"
                label="Password"
                placeholder="Create a password"
                value={password}
                onChangeText={value => {
                  setPassword(value);
                  if (errors.password) clearError('password');
                }}
                secureTextEntry={obscure}
                textContentType="newPassword"
                autoComplete="new-password"
                autoCapitalize="none"
                returnKeyType="done"
                onSubmitEditing={() => void submit()}
                right={
                  <TextInput.Icon
                    icon={obscure ? 'eye-outline' : 'eye-off-outline'}
                    onPress={() => setObscure(previous => !previous)}
                    accessibilityLabel={
                      obscure ? 'Show password' : 'Hide password'
                    }
                  />
                }
                error={Boolean(errors.password)}
                theme={theme}
                style={styles.input}
                outlineStyle={styles.inputOutline}
                accessibilityLabel="Password"
                accessibilityHint="Create a password with at least 6 characters"
              />
              <HelperText
                type="error"
                visible={Boolean(errors.password)}
                theme={theme}
              >
                {errors.password}
              </HelperText>
              <Text
                accessibilityLiveRegion="polite"
                style={[
                  styles.passwordGuidance,
                  passwordMeetsLength && styles.passwordGuidanceMet,
                ]}
              >
                {passwordMeetsLength
                  ? 'Minimum length met'
                  : `Use at least ${Validators.minPasswordLength} characters`}
              </Text>
            </View>

            <AuthSubmitButton
              label="Create account"
              loading={loading}
              onPress={() => void submit()}
            />

            <Text style={styles.reassurance}>
              Your personal information is protected.
            </Text>
          </View>
        </AuthCard>

        <View style={styles.footer}>
          <AuthSwitchPrompt
            prompt="Already have an account?"
            actionLabel="Sign in"
            disabled={loading}
            onPress={goToLogin}
          />

          <Pressable
            onPress={() => router.replace('/')}
            disabled={loading}
            accessibilityRole="button"
            accessibilityLabel="Continue exploring without creating an account"
            style={styles.guestAction}
          >
            <Text style={styles.guestActionText}>Continue exploring</Text>
          </Pressable>
        </View>
      </View>
    </AuthScaffold>
  );
}

const styles = StyleSheet.create({
  page: {
    paddingBottom: spacing.xl,
  },
  form: {
    gap: spacing.sm,
  },
  input: {
    minHeight: 56,
    backgroundColor: colors.surface,
    fontSize: 16,
  },
  inputOutline: {
    borderRadius: radius.md,
  },
  passwordGuidance: {
    color: colors.secondary,
    fontSize: 13,
    lineHeight: 19,
    marginHorizontal: spacing.md,
    marginTop: spacing.xs,
  },
  passwordGuidanceMet: {
    color: colors.success,
  },
  reassurance: {
    color: colors.secondary,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  footer: {
    alignItems: 'center',
    marginTop: spacing.lg,
  },
  guestAction: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    marginTop: spacing.xs,
  },
  guestActionText: {
    color: colors.primary,
    fontSize: 15,
    fontWeight: '600',
  },
});
