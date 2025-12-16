// Firebase Initialization
const app = firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

// DOM Elements
const authModal = document.getElementById('authModal');
const appContainer = document.getElementById('appContainer');
const closeAuth = document.getElementById('closeAuth');
const loginForm = document.getElementById('loginForm');
const signupForm = document.getElementById('signupForm');
const authTabs = document.querySelectorAll('.auth-tab');
const logoutBtn = document.getElementById('logoutBtn');
const userName = document.getElementById('userName');
const searchInput = document.getElementById('searchInput');
const clearSearch = document.getElementById('clearSearch');
const topicItems = document.querySelectorAll('.topic-item');
const completedCount = document.getElementById('completedCount');
const progressPercent = document.getElementById('progressPercent');
const progressText = document.getElementById('progressText');
const progressFill = document.getElementById('progressFill');
const resetProgress = document.getElementById('resetProgress');
const scrollToTop = document.getElementById('scrollToTop');
const totalTopics = document.getElementById('totalTopics');

// Global Variables
let currentUser = null;
let completedTopics = new Set();
const TOTAL_TOPICS = 52;

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    initAuth();
    initEventListeners();
    totalTopics.textContent = TOTAL_TOPICS;
});

// Authentication Functions
function initAuth() {
    // Check if user is logged in
    auth.onAuthStateChanged(async (user) => {
        if (user) {
            currentUser = user;
            await loadUserProgress();
            showApp();
        } else {
            showAuthModal();
        }
    });
}

function showAuthModal() {
    authModal.style.display = 'flex';
    appContainer.style.display = 'none';
}

function showApp() {
    authModal.style.display = 'none';
    appContainer.style.display = 'block';
    userName.textContent = currentUser.displayName || currentUser.email;
}

// Auth Tab Switching
authTabs.forEach(tab => {
    tab.addEventListener('click', () => {
        const tabId = tab.dataset.tab;
        
        // Update active tab
        authTabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        
        // Show corresponding form
        document.querySelectorAll('.auth-form').forEach(form => {
            form.classList.remove('active');
        });
        document.getElementById(`${tabId}Form`).classList.add('active');
    });
});

// Close Auth Modal
closeAuth.addEventListener('click', () => {
    if (!currentUser) {
        alert('You must login to use this application!');
        return;
    }
});

// Login
loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;
    const errorElement = document.getElementById('loginError');
    
    try {
        const userCredential = await auth.signInWithEmailAndPassword(email, password);
        currentUser = userCredential.user;
        await loadUserProgress();
        showApp();
        showNotification('Welcome back!');
    } catch (error) {
        errorElement.textContent = getErrorMessage(error.code);
    }
});

// Sign Up
signupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const name = document.getElementById('signupName').value;
    const email = document.getElementById('signupEmail').value;
    const password = document.getElementById('signupPassword').value;
    const confirmPassword = document.getElementById('confirmPassword').value;
    const errorElement = document.getElementById('signupError');
    
    // Validation
    if (password !== confirmPassword) {
        errorElement.textContent = 'Passwords do not match!';
        return;
    }
    
    if (password.length < 6) {
        errorElement.textContent = 'Password must be at least 6 characters!';
        return;
    }
    
    try {
        const userCredential = await auth.createUserWithEmailAndPassword(email, password);
        
        // Update display name
        await userCredential.user.updateProfile({
            displayName: name
        });
        
        // Create user document in Firestore
        await db.collection('users').doc(userCredential.user.uid).set({
            name: name,
            email: email,
            createdAt: firebase.firestore.FieldValue.serverTimestamp(),
            completedTopics: []
        });
        
        currentUser = userCredential.user;
        await loadUserProgress();
        showApp();
        showNotification('Account created successfully!');
    } catch (error) {
        errorElement.textContent = getErrorMessage(error.code);
    }
});

// Logout
logoutBtn.addEventListener('click', async () => {
    try {
        await auth.signOut();
        currentUser = null;
        completedTopics.clear();
        showAuthModal();
        showNotification('Logged out successfully!');
    } catch (error) {
        console.error('Logout error:', error);
    }
});

// Load User Progress from Firestore
async function loadUserProgress() {
    if (!currentUser) return;
    
    try {
        const userDoc = await db.collection('users').doc(currentUser.uid).get();
        
        if (userDoc.exists) {
            const data = userDoc.data();
            const savedTopics = data.completedTopics || [];
            
            // Clear existing completed topics
            topicItems.forEach(item => {
                item.classList.remove('completed');
            });
            
            // Mark saved topics as completed
            savedTopics.forEach(topicName => {
                const topicElement = document.querySelector(`.topic-item[data-topic="${topicName}"]`);
                if (topicElement) {
                    topicElement.classList.add('completed');
                    completedTopics.add(topicName);
                }
            });
            
            updateProgress();
        }
    } catch (error) {
        console.error('Error loading progress:', error);
    }
}

// Save Progress to Firestore
async function saveProgress() {
    if (!currentUser) return;
    
    try {
        await db.collection('users').doc(currentUser.uid).update({
            completedTopics: Array.from(completedTopics),
            lastUpdated: firebase.firestore.FieldValue.serverTimestamp()
        });
    } catch (error) {
        console.error('Error saving progress:', error);
    }
}

// Topic Click Handler
topicItems.forEach(item => {
    item.addEventListener('click', async (e) => {
        e.preventDefault();
        
        if (e.target === item || e.target.tagName === 'A') {
            // Mark as completed/incomplete
            const topicName = item.dataset.topic;
            
            if (item.classList.contains('completed')) {
                item.classList.remove('completed');
                completedTopics.delete(topicName);
            } else {
                item.classList.add('completed');
                completedTopics.add(topicName);
                showNotification(`Marked "${topicName}" as completed!`);
            }
            
            updateProgress();
            await saveProgress();
            
            // Open video in new tab if not marking completion
            if (e.target === item) {
                window.open(item.href, '_blank');
            }
        }
    });
});

// Update Progress Display
function updateProgress() {
    const completed = completedTopics.size;
    const percentage = Math.round((completed / TOTAL_TOPICS) * 100);
    
    completedCount.textContent = completed;
    progressPercent.textContent = `${percentage}%`;
    progressText.textContent = `${completed} of ${TOTAL_TOPICS} topics completed`;
    progressFill.style.width = `${percentage}%`;
}

// Reset Progress
resetProgress.addEventListener('click', async () => {
    if (confirm('Are you sure you want to reset all progress?')) {
        topicItems.forEach(item => {
            item.classList.remove('completed');
        });
        
        completedTopics.clear();
        updateProgress();
        await saveProgress();
        showNotification('Progress reset successfully!');
    }
});

// Search Functionality
searchInput.addEventListener('input', () => {
    const searchTerm = searchInput.value.toLowerCase().trim();
    
    topicItems.forEach(item => {
        const topic = item.dataset.topic.toLowerCase();
        const level = item.closest('.level-card');
        
        if (topic.includes(searchTerm)) {
            item.style.display = 'flex';
            level.style.display = 'block';
        } else {
            item.style.display = 'none';
        }
        
        // Check if level has any visible topics
        const visibleTopics = level.querySelectorAll('.topic-item[style="display: flex"]');
        if (visibleTopics.length === 0) {
            level.style.display = 'none';
        }
    });
});

clearSearch.addEventListener('click', () => {
    searchInput.value = '';
    topicItems.forEach(item => {
        item.style.display = 'flex';
    });
    document.querySelectorAll('.level-card').forEach(level => {
        level.style.display = 'block';
    });
});

// Scroll to Top
scrollToTop.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
});

window.addEventListener('scroll', () => {
    if (window.scrollY > 300) {
        scrollToTop.style.display = 'flex';
    } else {
        scrollToTop.style.display = 'none';
    }
});

// Event Listeners Initialization
function initEventListeners() {
    // Enter key in search
    searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
        }
    });
    
    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
        // Ctrl/Cmd + F to focus search
        if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
            e.preventDefault();
            searchInput.focus();
        }
        
        // Escape to clear search
        if (e.key === 'Escape' && document.activeElement === searchInput) {
            searchInput.value = '';
            clearSearch.click();
        }
    });
}

// Helper Functions
function getErrorMessage(errorCode) {
    const messages = {
        'auth/email-already-in-use': 'Email already in use!',
        'auth/invalid-email': 'Invalid email address!',
        'auth/weak-password': 'Password is too weak!',
        'auth/user-not-found': 'User not found!',
        'auth/wrong-password': 'Wrong password!',
        'auth/too-many-requests': 'Too many attempts. Try again later!'
    };
    
    return messages[errorCode] || 'An error occurred. Please try again!';
}

function showNotification(message) {
    // Remove existing notification
    const existing = document.querySelector('.notification');
    if (existing) existing.remove();
    
    // Create notification
    const notification = document.createElement('div');
    notification.className = 'notification';
    notification.textContent = message;
    
    document.body.appendChild(notification);
    
    // Remove after 3 seconds
    setTimeout(() => {
        if (notification.parentNode) {
            notification.remove();
        }
    }, 3000);
}

// Initialize progress on load
updateProgress();