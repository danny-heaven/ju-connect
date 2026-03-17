import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  Image,
  FlatList,
  Alert,
  TouchableOpacity,
  Modal,
  Pressable,
  StyleSheet,
  Dimensions,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, useRouter } from 'expo-router';
import LoadingPlaceholder from '../../components/userFeed/LoadingPlaceholder';
import { supabase } from '../../app/supa/supabase-client';
import moment from 'moment';
import { LinearGradient } from 'expo-linear-gradient';
const { width } = Dimensions.get('window');
const POSTS_PER_PAGE = 10;
const POST_IMAGE_SIZE = width;
const AVATAR_SIZE = 44;

const AuthProfile = () => {
  const [userInfo, setUserInfo] = useState(null);
  const [userPosts, setUserPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState(null);
  const [showMenu, setShowMenu] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [selectedPost, setSelectedPost] = useState(null);
  const [editingPost, setEditingPost] = useState(null);
  const [editContent, setEditContent] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [page, setPage] = useState(0);
  const router = useRouter();

  const styles = useMemo(() => getStyles(), []);

  const fetchPosts = useCallback(async (pageNumber, isInitial = false) => {
    if (!hasMore && !isInitial) return;

    try {
      if (!isInitial) setLoadingMore(true);

      const { data: postsData, error: postsError } = await supabase
        .from('posts')
        .select('id, owner, content, created_at, post_image')
        .eq('owner', userId)
        .order('created_at', { ascending: false })
        .range(pageNumber * POSTS_PER_PAGE, (pageNumber + 1) * POSTS_PER_PAGE - 1);

      if (postsError) throw postsError;
      if (postsData.length === 0) {
        setHasMore(false);
        return;
      }

      setUserPosts(prev => isInitial ? postsData : [...prev, ...postsData]);
      setPage(pageNumber);
      setHasMore(postsData.length === POSTS_PER_PAGE);
    } catch (error) {
      console.error('Error fetching posts:', error);
      Alert.alert('Error', 'Failed to load posts');
    } finally {
      if (isInitial) setLoading(false);
      else setLoadingMore(false);
    }
  }, [hasMore, userId]);

  useEffect(() => {
    let isMounted = true;
    let profileSubscription = null;
    let postsSubscription = null;

    const initialize = async () => {
      try {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        
        if (sessionError) {
          throw new Error(sessionError.message || "Failed to get session");
        }

        if (!sessionData.session?.user) {
          router.push(`../Account/account`);
          return;
        }

        const currentUserId = sessionData.session.user.id;
        if (!isMounted) return; 
        
        setUserId(currentUserId); 

        const { data: profileData, error: profileError } = await supabase
          .from('profiles')
          .select('id, full_name,role, username, avatar_url, website')
          .eq('id', currentUserId)
          .single();

        let finalProfileData = profileData;

        if (!profileData && !profileError) {
          const newProfile = {
            id: currentUserId,
            full_name: sessionData.session.user.user_metadata?.full_name || 'Anonymous',
            username: sessionData.session.user.user_metadata?.username || `user_${currentUserId.slice(0, 8)}`,
            avatar_url: 'https://plabsphere.com/images/default_avatar.jpg',
          };

          const { error: insertError } = await supabase.from('profiles').insert(newProfile);
          
          if (insertError) {
            throw new Error(insertError.message || "Failed to create profile");
          }
          
          finalProfileData = newProfile;
        } else if (profileError) {
          throw new Error(profileError.message || "Failed to fetch profile");
        }

        if (!isMounted) return;
        setUserInfo(finalProfileData);

        await fetchPosts(0, true);

        if (isMounted) {
          setupRealtimeSubscriptions(currentUserId);
        }
      } catch (error) {
        console.error('Initialization error:', error);
        if (isMounted) {
          Alert.alert('Error', error.message || "Failed to initialize profile");
          setLoading(false);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    const setupRealtimeSubscriptions = (currentUserId) => {
      profileSubscription = supabase
        .channel('profile-changes')
        .on(
          'postgres_changes',
          {
            event: 'UPDATE',
            schema: 'public',
            table: 'profiles',
            filter: `id=eq.${currentUserId}`
          },
          (payload) => {
            if (isMounted) setUserInfo(payload.new);
          }
        )
        .subscribe();

      postsSubscription = supabase
        .channel('profile-posts-changes')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'posts',
            filter: `owner=eq.${currentUserId}`
          },
          async (payload) => {
            if (!isMounted) return;
            try {
              switch (payload.eventType) {
                case 'INSERT':
                  const newPost = { ...payload.new };
                  setUserPosts(prev => {
                    const updatedPosts = [newPost, ...prev.filter(p => p.id !== newPost.id)];
                    return updatedPosts.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
                  });
                  break;

                case 'UPDATE':
                  setUserPosts(prev => prev.map(post => 
                    post.id === payload.new.id ? { 
                      ...post, 
                      content: payload.new.content,
                      post_image: payload.new.post_image,
                      created_at: payload.new.created_at,
                    } : post
                  ));
                  break;

                case 'DELETE':
                  setUserPosts(prev => prev.filter(post => post.id !== payload.old.id));
                  break;
              }
            } catch (error) {
              console.error('Error handling post change:', error);
            }
          }
        )
        .subscribe((status, err) => {
          if (err) console.error('Posts subscription error:', err);
        });

      return () => {
        isMounted = false;
        if (profileSubscription) supabase.removeChannel(profileSubscription);
        if (postsSubscription) supabase.removeChannel(postsSubscription);
      };
    };

    initialize();

    return () => {
      isMounted = false;
      if (profileSubscription) supabase.removeChannel(profileSubscription);
      if (postsSubscription) supabase.removeChannel(postsSubscription);
    };
  }, [fetchPosts]);

  const handleLogout = async () => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;

      router.replace('/');
      setShowLogoutModal(false);
    } catch (error) {
      console.error('Error signing out:', error);
      Alert.alert('Error', 'Failed to sign out.');
    }
  };

  const handleEditPost = async () => {
    if (!editingPost || !editContent.trim()) return;

    try {
      setUserPosts(prev => prev.map(post => 
        post.id === editingPost.id ? { 
          ...post, 
          content: editContent.trim(),
          created_at: new Date().toISOString()
        } : post
      ));

      const { error } = await supabase
        .from('posts')
        .update({ 
          content: editContent.trim(),
          created_at: new Date().toISOString()
        })
        .eq('id', editingPost.id)
        .eq('owner', userId);

      if (error) throw error;

      setEditingPost(null);
      setEditContent('');
      setShowMenu(false);
      Alert.alert('Success', 'Post updated successfully.');
    } catch (error) {
      console.error('Error updating post:', error);
      setUserPosts(prev => prev.map(post => 
        post.id === editingPost.id ? { ...post, content: editingPost.content } : post
      ));
      Alert.alert('Error', 'Failed to update post.');
    }
  };

  const handleDeletePost = async () => {
    if (!selectedPost) return;

    try {
      setUserPosts(prev => prev.filter(post => post.id !== selectedPost.id));

      await Promise.all([
        supabase.from('reports').delete().eq('post_id', selectedPost.id)
      ]);

      const { error } = await supabase
        .from('posts')
        .delete()
        .eq('id', selectedPost.id)
        .eq('owner', userId);

      if (error) throw error;

      setShowMenu(false);
      setSelectedPost(null);
      Alert.alert('Success', 'Post deleted successfully.');
    } catch (error) {
      console.error('Error deleting post:', error);
      await fetchPosts(page, true);
      Alert.alert('Error', 'Failed to delete post.');
    }
  };

  const loadMorePosts = useCallback(() => {
    if (!loadingMore && hasMore) {
      fetchPosts(page + 1);
    }
  }, [loadingMore, hasMore, page, fetchPosts]);
const renderPost = useCallback(({ item }) => {
  if (userInfo.role !== 'admin') return null;

  return (
    <View style={styles.postContainer}>
      <View style={styles.postHeader}>
        <View style={styles.userInfo}>
          <Image 
            source={{ uri: userInfo.avatar_url }} 
            style={styles.avatar}
          />
          <View>
            <Text style={styles.userName}>{userInfo?.full_name || 'Anonymous'}</Text>
            <Text style={styles.timeStamp}>{moment(item.created_at).fromNow()}</Text>
          </View>
        </View>
        <TouchableOpacity onPress={() => {
          setSelectedPost(item);
          setShowMenu(true);
        }}>
          <Ionicons name="ellipsis-vertical" size={24} color="#666" />
        </TouchableOpacity>
      </View>

      {item.owner === userId && (
        <View style={styles.ownerBadge}>
          <Text style={styles.ownerText}>Owner</Text>
        </View>
      )}

      {editingPost?.id === item.id ? (
        <View style={styles.editContainer}>
          <TextInput
            style={styles.editInput}
            value={editContent}
            onChangeText={setEditContent}
            multiline
            placeholder="Edit your post..."
          />
          <View style={styles.editActions}>
            <TouchableOpacity 
              style={[styles.editActionButton, styles.cancelButton]}
              onPress={() => {
                setEditingPost(null);
                setEditContent('');
              }}
            >
              <Text style={styles.editActionText}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.editActionButton, styles.saveButton]}
              onPress={handleEditPost}
              disabled={!editContent.trim()}
            >
              <Text style={[styles.editActionText, !editContent.trim() && styles.disabledText]}>Save</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <Text style={styles.postText}>{item.content}</Text>
      )}

      {item.post_image && (
        <Image 
          source={{ uri: item.post_image }} 
          style={styles.postImage}
          resizeMode="contain"
        />
      )}
    </View>
  );
}, [ userId, userInfo, editingPost, editContent]);


  const MenuModal = useCallback(() => (
    <Modal
      animationType="fade"
      transparent={true}
      visible={showMenu}
      onRequestClose={() => setShowMenu(false)}
    >
      <Pressable style={styles.modalOverlay} onPress={() => {
        setShowMenu(false);
        setEditingPost(null);
        setEditContent('');
      }}>
        <View style={styles.menuContainer}>
          <View style={styles.menuHeader} />
          {selectedPost?.owner === userId && (
            <>
              <TouchableOpacity 
                style={styles.menuItem} 
                onPress={() => {
                  setEditingPost(selectedPost);
                  setEditContent(selectedPost.content);
                  setShowMenu(false);
                }}
              >
                <Ionicons name="pencil" size={24} color="#1aa4ffff" />
                <Text style={styles.menuText}>Edit Post</Text>
              </TouchableOpacity>
              <TouchableOpacity 
                style={styles.menuItem} 
                onPress={handleDeletePost}
              >
                <Ionicons name="trash" size={24} color="tomato" />
                <Text style={[styles.menuText, { color: 'tomato' }]}>Delete Post</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      </Pressable>
    </Modal>
  ), [showMenu, selectedPost, userId]);

  const LogoutModal = useCallback(() => (
    <Modal
      animationType="fade"
      transparent={true}
      visible={showLogoutModal}
      onRequestClose={() => setShowLogoutModal(false)}
    >
      <Pressable style={styles.modalOverlay} onPress={() => setShowLogoutModal(false)}>
        <View style={styles.logoutModalContainer}>
          <Text style={styles.logoutModalTitle}>Log Out</Text>
          <Text style={styles.logoutModalText}>Are you sure you want to log out?</Text>
          <View style={styles.logoutModalButtons}>
            <Pressable
              style={[styles.modalButton, styles.cancelButton]}
              onPress={() => setShowLogoutModal(false)}
            >
              <Text style={styles.modalButtonText}>Cancel</Text>
            </Pressable>
            <Pressable
              style={[styles.modalButton, styles.logoutButton]}
              onPress={handleLogout}
            >
              <Text style={[styles.modalButtonText, styles.logoutButtonText]}>Log Out</Text>
            </Pressable>
          </View>
        </View>
      </Pressable>
    </Modal>
  ), [showLogoutModal]);

  const renderHeader = useCallback(() => (
  <View style={styles.profileHeader}>
    <View style={styles.profileTopSection}>
      <TouchableOpacity 
        onPress={() => router.push({ 
          pathname: '/edit/edit', 
          params: { user: JSON.stringify(userInfo) } 
        })}
        style={styles.avatarContainer}
      >
        <Image 
          source={{ uri: userInfo?.avatar_url || 'https://plabsphere.com/images/default_avatar.jpg' }} 
          style={styles.profileAvatar}
        />
        <View style={styles.editIcon}>
          <Ionicons name="pencil" size={16} color="white" />
        </View>
      </TouchableOpacity>

      <View style={styles.profileStats}>
        <View style={styles.statItem}>
          {userInfo.role === 'admin' ? (
            <>
              <Text style={styles.statNumber}>{userPosts.length}</Text>
              <Text style={styles.statLabel}>Posts</Text>
            </>
          ) : (
            <Text style={styles.statLabel}>
              {userInfo.role
                .split('_')
                .map(word => word.charAt(0).toUpperCase() + word.slice(1))
                .join(' ')}
            </Text>
          )}
        </View>
      </View>

      <TouchableOpacity 
        style={styles.settingsButton}
        onPress={() => setShowLogoutModal(true)}
      >
        <Ionicons name="settings-outline" size={24} color="#666" />
      </TouchableOpacity>
    </View>

    <View style={styles.profileInfo}>
      <View style={styles.profileNameRow}>
        <Text style={styles.profileName}>{userInfo?.full_name || 'Anonymous'}</Text>
        {userInfo?.verified && (
          <Ionicons 
            name="checkmark-circle" 
            size={20} 
            color="#3B82F6" 
            style={styles.verifiedIcon} 
          />
        )}
      </View>

      {userInfo?.username && (
        <Text style={styles.profileUsername}>@{userInfo.username}</Text>
      )}
      {userInfo?.website && (
        <Text style={styles.profileWebsite}>{userInfo.website}</Text>
      )}
    </View>

  </View>
), [userInfo, userPosts.length, userId]);


  if (loading) return <LoadingPlaceholder />;
  if (!userInfo) return <View style={styles.centered}><Text>User not found</Text></View>;

  return (
    <View style={styles.container}>
   
  <FlatList
    data={userPosts}
    keyExtractor={(item) => item.id}
    renderItem={renderPost}
    ListHeaderComponent={renderHeader}
    showsVerticalScrollIndicator={false}
    contentContainerStyle={styles.flatListContent}
    onEndReached={loadMorePosts}
    onEndReachedThreshold={0.5}
    maxToRenderPerBatch={5}
    updateCellsBatchingPeriod={100}
    windowSize={7}
    initialNumToRender={5}
    ListFooterComponent={
      loadingMore ? (
        <ActivityIndicator size="large" color="#1aa4ffff" style={styles.loader} />
      ) : !hasMore ? (
        <Text style={styles.endText}></Text>
      ) : null
    }
  />


      <MenuModal />
      <LogoutModal />
    </View>
  );
};

const getStyles = () => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FAFAFA',
  },
  flatListContent: {
    paddingVertical: 8,
  },
  profileHeader: {
    padding: 16,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#ededed',
  },
  profileTopSection: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    position: 'relative',
  },
  avatarContainer: {
    position: 'relative',
    marginRight: 20,
  },
  profileAvatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 1,
    borderColor: '#ededed',
  },
  editIcon: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: '#1aa4ffff',
    borderRadius: 12,
    padding: 4,
  },
  profileStats: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'flex-start',
  },
  statItem: {
    alignItems: 'center',
  },
  statNumber: {
    fontSize: 18,
    fontWeight: '600',
    color: '#262626',
  },
  statLabel: {
    fontSize: 14,
    color: '#8e8e8e',
    marginTop: 4,
  },
  profileInfo: {
    marginBottom: 16,
  },
  profileName: {
    fontSize: 18,
    fontWeight: '600',
    color: '#262626',
    marginBottom: 4,
  },
  profileUsername: {
    fontSize: 16,
    color: '#666',
    marginBottom: 4,
  },
  profileWebsite: {
    fontSize: 16,
    color: '#1aa4ffff',
  },
  settingsButton: {
    position: 'absolute',
    right: 0,
    top: 0,
    padding: 8,
  },
  verifyButton: {
    backgroundColor: '#1aa4ffff',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: 'center',
  },
  verifyButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  postContainer: {
    backgroundColor: '#fff',
    borderRadius: 12,
    marginHorizontal: 0,
    marginVertical: 8,
    padding: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.07,
    shadowRadius: 2,
    elevation: 1,
    borderWidth: 1,
    borderColor: '#ededed',
  },
  postHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 8,
  },
  userInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: AVATAR_SIZE / 2,
    marginRight: 10,
    borderWidth: 1,
    borderColor: '#ededed',
  },
  userName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#262626',
  },
  timeStamp: {
    fontSize: 12,
    color: '#8e8e8e',
    marginTop: 2,
  },
  postText: {
    fontSize: 15,
    color: '#262626',
    lineHeight: 20,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  profileNameRow: {
  flexDirection: 'row',
  alignItems: 'center',
  gap: 6,
},
endContainer: {
    padding: 16,
    borderRadius: 20,
    marginHorizontal: 32,
    marginVertical: 16,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#667EEA',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },
  endText: {
    textAlign: 'center',
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
verifiedIcon: {
  marginLeft: 6,
  marginTop: 1,
},

  postImage: {
    width: POST_IMAGE_SIZE,
    height: POST_IMAGE_SIZE,
    backgroundColor: '#eee',
  },
  ownerBadge: {
    backgroundColor: '#f0f0f0',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    padding: 6,
    borderRadius: 8,
    alignSelf: 'flex-start',
    marginBottom: 8,
    marginLeft: 12,
  },
  ownerText: {
    color: '#1aa4ffff',
    fontSize: 12,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  menuContainer: {
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 16,
  },
  menuHeader: {
    width: 40,
    height: 4,
    backgroundColor: '#C7C7CC',
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 16,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
  },
  menuText: {
    fontSize: 17,
    marginLeft: 16,
    color: '#1aa4ffff',
  },
  logoutModalContainer: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    margin: 20,
    alignItems: 'center',
  },
  logoutModalTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#262626',
    marginBottom: 12,
  },
  logoutModalText: {
    fontSize: 16,
    color: '#666',
    marginBottom: 20,
    textAlign: 'center',
  },
  logoutModalButtons: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    width: '100%',
  },
  modalButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 8,
    alignItems: 'center',
    marginHorizontal: 5,
  },
  cancelButton: {
    backgroundColor: '#f0f0f0',
  },
  logoutButton: {
    backgroundColor: '#1aa4ffff',
  },
  modalButtonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#262626',
  },
  logoutButtonText: {
    color: '#fff',
  },
  editContainer: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  editInput: {
    borderWidth: 1,
    borderColor: '#ededed',
    borderRadius: 8,
    padding: 10,
    fontSize: 15,
    minHeight: 100,
    marginBottom: 12,
    backgroundColor: '#f9f9f9',
  },
  editActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  editActionButton: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
  },
  saveButton: {
    backgroundColor: '#1aa4ffff',
  },
  editActionText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#fff',
  },
  disabledText: {
    opacity: 0.5,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loader: {
    marginVertical: 16,
  },
  endText: {
    textAlign: 'center',
    marginVertical: 16,
    color: '#666',
  },
});

export default React.memo(AuthProfile);