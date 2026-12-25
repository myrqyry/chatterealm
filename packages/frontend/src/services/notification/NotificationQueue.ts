import { NotificationData } from '../../types/notification';
import { useClientStateStore } from '../../stores/clientStateStore';

class NotificationQueue {
  private maxNotifications: number;

  constructor(maxNotifications: number = 5) {
    this.maxNotifications = maxNotifications;
  }

  addNotification(notification: Omit<NotificationData, 'id'>) {
    const store = useClientStateStore.getState();
    const currentNotifications = store.notifications;

    // Create notification with ID
    const newNotification: NotificationData = {
      ...notification,
      id: `notification-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
    };

    // Add to beginning and limit
    const updatedNotifications = [newNotification, ...currentNotifications].slice(0, this.maxNotifications);

    // Update store
    useClientStateStore.setState({notifications:updatedNotifications});

    // Auto-remove after duration if specified
    if (newNotification.duration && !newNotification.persistent) {
      setTimeout(() => {
        this.removeNotification(newNotification.id);
      }, newNotification.duration);
    }
  }

  removeNotification(id: string) {
    const store = useClientStateStore.getState();
    store.removeNotification(id);
  }

  getNotifications(): NotificationData[] {
    return useClientStateStore.getState().notifications;
  }

  // Legacy subscribe method for backward compatibility - returns empty unsubscribe
  subscribe(callback: (notifications: NotificationData[]) => void) {
    // Since we're using Zustand now, we don't need subscribers
    // Components should use useClientStateStore directly
    callback(this.getNotifications());
    return useClientStateStore.subscribe((state,previous)=>{if(state.notifications!==previous.notifications)callback(state.notifications);});
  }
}

export const notificationQueue = new NotificationQueue();