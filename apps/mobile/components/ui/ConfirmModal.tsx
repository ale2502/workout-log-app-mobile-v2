import { Modal, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Spacing } from '@/constants/theme';

type ConfirmModalProps = {
  visible: boolean;
  title: string;
  message: string;
  keepTitle: string;
  confirmTitle: string;
  onKeep: () => void;
  onConfirm: () => void;
};

// A bordered card with two actions: a safe "keep" button and a red confirm button.
export function ConfirmModal({
  visible,
  title,
  message,
  keepTitle,
  confirmTitle,
  onKeep,
  onConfirm,
}: ConfirmModalProps) {
  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onKeep}>
      <View style={styles.backdrop}>
        <Card bordered style={styles.card}>
          <AppText variant="cell">{title}</AppText>
          <AppText variant="caption" color="mutedText">
            {message}
          </AppText>

          <View style={styles.actions}>
            <View style={styles.action}>
              <Button title={keepTitle} variant="secondary" size="md" onPress={onKeep} />
            </View>
            <View style={styles.action}>
              <Button
                title={confirmTitle}
                variant="destructive"
                size="md"
                onPress={onConfirm}
              />
            </View>
          </View>
        </Card>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xxl,
  },
  card: {
    width: '100%',
    maxWidth: 360,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginTop: Spacing.sm,
  },
  action: {
    flex: 1,
  },
});
