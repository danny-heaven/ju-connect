import React, { useState, useEffect } from 'react';
import { 
  View, 
  Text, 
  TouchableOpacity, 
  StyleSheet, 
  ScrollView,
  Modal,
  Pressable,
  ActivityIndicator
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { supabase } from '../../app/supa/supabase-client';

const Report = () => {
  const { id: postId } = useLocalSearchParams();
  const [selectedReason, setSelectedReason] = useState(null);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);

  useEffect(() => {
    const fetchUser = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      setCurrentUser(user);
    };
    fetchUser();
  }, []);

  const reportReasons = [
    { id: 1, title: 'Sexual Harassment', icon: 'warning', type: 'sexual_harassment' }, 
    { id: 2, title: 'Hate Speech', icon: 'ban', type: 'hate_speech' }, 
    { id: 3, title: 'Violence or Threats', icon: 'gavel', type: 'violence_threats' }, 
    { id: 4, title: 'Suicide or Self-Harm', icon: 'heartbeat', type: 'self_harm' },
    { id: 5, title: 'Adult Content', icon: 'eye-slash', type: 'adult_content' }, 
    { id: 6, title: "I don't want to see this", icon: 'thumbs-down', type: 'other' }, 
  ];

  const handleSubmit = async () => {
    if (!selectedReason || !currentUser || !postId) return;
    
    setIsSubmitting(true);
    
    try {
      // First create the report
      const { error: reportError } = await supabase
        .from('reports')
        .insert([{
          reporter_id: currentUser.id,
          post_id: postId,
          reason: selectedReason.type,
          status: 'pending',
          reported_at: new Date().toISOString()
        }]);

      if (reportError) throw reportError;

      // Then create a notification for admins
      const { error: notificationError } = await supabase
        .from('admin_notifications')
        .insert([{
          type: 'new_report',
          content: `New report for post ${postId}: ${selectedReason.title}`,
          related_id: postId,
          created_at: new Date().toISOString()
        }]);

      if (notificationError) throw notificationError;

      setShowConfirmation(true);
    } catch (error) {
      console.error('Error submitting report:', error);
      alert('Failed to submit report. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Report Post</Text>
        <Text style={styles.subtitle}>
          If someone is in immediate danger, get help before reporting to Unison. Don't wait.
        </Text>
      </View>

      <Text style={styles.sectionTitle}>Why are you reporting this post?</Text>

      <View style={styles.reasonsContainer}>
        {reportReasons.map((reason) => (
          <TouchableOpacity
            key={reason.id}
            style={[
              styles.reasonItem,
              selectedReason?.id === reason.id && styles.selectedReason
            ]}
            onPress={() => setSelectedReason(reason)}
          >
            <FontAwesome 
              name={reason.icon} 
              size={20} 
              color={selectedReason?.id === reason.id ? '#1aa4ffff' : '#666'} 
              style={styles.reasonIcon}
            />
            <Text style={[
              styles.reasonText,
              selectedReason?.id === reason.id && styles.selectedReasonText
            ]}>
              {reason.title}
            </Text>
            {selectedReason?.id === reason.id && (
              <Ionicons name="checkmark-circle" size={20} color="#1aa4ffff" />
            )}
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity
        style={[
          styles.submitButton,
          (!selectedReason || isSubmitting) && styles.disabledButton
        ]}
        onPress={handleSubmit}
        disabled={!selectedReason || isSubmitting}
      >
        {isSubmitting ? (
          <ActivityIndicator color="white" />
        ) : (
          <Text style={styles.submitButtonText}>Submit Report</Text>
        )}
      </TouchableOpacity>

      {/* Confirmation Modal */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={showConfirmation}
        onRequestClose={() => {
          setShowConfirmation(false);
          router.back();
        }}
      >
        <Pressable 
          style={styles.modalOverlay} 
          onPress={() => {
            setShowConfirmation(false);
            router.back();
          }}
        >
          <View style={styles.modalContent}>
            <Ionicons name="checkmark-circle" size={48} color="#4CAF50" style={styles.modalIcon} />
            <Text style={styles.modalTitle}>Report Submitted</Text>
            <Text style={styles.modalText}>
              Thank you for helping keep Unison safe. We've received your report and will review it shortly.
            </Text>
            <TouchableOpacity
              style={styles.modalButton}
              onPress={() => {
                setShowConfirmation(false);
                router.back();
              }}
            >
              <Text style={styles.modalButtonText}>Close</Text>
            </TouchableOpacity>
          </View>
        </Pressable>
      </Modal>
    </ScrollView>
  );
};
const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    backgroundColor: '#FAFAFA',
    paddingHorizontal: 16,
    paddingBottom: 24,
  },
  header: {
    marginBottom: 24,
    paddingTop: 16,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '600',
    color: '#262626',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#262626',
    marginBottom: 16,
  },
  reasonsContainer: {
    backgroundColor: '#fff',
    borderRadius: 12,
    marginBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.07,
    shadowRadius: 2,
    elevation: 1,
    borderWidth: 1,
    borderColor: '#ededed',
  },
  reasonItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#f0f0f0',
  },
  selectedReason: {
    backgroundColor: '#F5F5FF',
  },
  reasonIcon: {
    marginRight: 12,
    width: 24,
    textAlign: 'center',
  },
  reasonText: {
    flex: 1,
    fontSize: 16,
    color: '#262626',
  },
  selectedReasonText: {
    color: '#1aa4ffff',
    fontWeight: '500',
  },
  submitButton: {
    backgroundColor: '#1aa4ffff',
    borderRadius: 8,
    paddingVertical: 14,
    alignItems: 'center',
  },
  disabledButton: {
    backgroundColor: '#C7C7CC',
  },
  submitButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 24,
    width: '80%',
    alignItems: 'center',
  },
  modalIcon: {
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#262626',
    marginBottom: 8,
    textAlign: 'center',
  },
  modalText: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
  },
  modalButton: {
    backgroundColor: '#1aa4ffff',
    borderRadius: 8,
    paddingVertical: 12,
    paddingHorizontal: 24,
    alignSelf: 'stretch',
    alignItems: 'center',
  },
  modalButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: '600',
  },
});

export default Report;