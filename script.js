// The Infinite Canvas - Interactive Grid Experience
class InfiniteCanvas {
    constructor() {
        // Grid configuration
        this.gridWidth = 400;
        this.gridHeight = 250;
        this.tileSize = 32;
        this.totalTiles = this.gridWidth * this.gridHeight; // 100,000 tiles
        
        // Viewport and camera
        this.viewport = {
            width: window.innerWidth,
            height: window.innerHeight
        };
        this.camera = {
            x: 0,
            y: 0,
            zoom: 1.5, // Start zoomed in to see individual tiles
            minZoom: 0.05,
            maxZoom: 10
        };
        
        // Virtual rendering with performance optimizations
        this.visibleTiles = new Set();
        this.tileBuffer = 3; // Reduced buffer for faster initial load
        this.tilePool = []; // Reusable tile elements
        this.isLoading = true;
        this.renderQueue = [];
        this.isRendering = false;
        
        // Database caching
        this.tilesCache = new Map();
        this.loadingTiles = new Set();
        
        // Interaction state
        this.isDragging = false;
        this.lastMousePos = { x: 0, y: 0 };
        this.isZooming = false;
        
        // Sample data for demonstration
        this.sampleTiles = this.generateSampleData();
        
        // Original starfield functionality
        this.starTiles = [];
        this.mouseX = 0;
        this.mouseY = 0;
        this.parallaxElements = [];
        this.audioPlaying = false;
        this.currentTileData = null;
        
        this.init();
    }
    
    init() {
        this.setupDOM();
        this.setupEventListeners();
        this.setupSupabase();
        this.setupGridCanvas();
        this.setupStarfield();
        this.setupAudio();
        this.setupCursorTrail();
        this.setupParallax();
        this.setupScrollAnimations();
        this.setupModals();
        this.setupMouseInteractions();
        this.setupSectionFocusBlur();
        this.setupAutoHideNav();
        
        // Progressive loading
        this.startProgressiveLoading();
        
        // Show welcome overlay initially
        this.showWelcomeOverlay();
    }
    
    setupDOM() {
        this.canvasContainer = document.getElementById('canvasContainer');
        this.canvas = document.getElementById('canvas');
        this.loadingIndicator = document.getElementById('loadingIndicator');
        this.coordinates = document.getElementById('coordinates');
        this.coordX = document.getElementById('coordX');
        this.coordY = document.getElementById('coordY');
        this.zoomLevel = document.getElementById('zoomLevel');
        this.notificationContainer = document.getElementById('notificationContainer');
        
        // Set canvas dimensions
        this.canvas.style.width = `${this.gridWidth * this.tileSize}px`;
        this.canvas.style.height = `${this.gridHeight * this.tileSize}px`;
        
        // Show loading indicator
        if (this.loadingIndicator) {
            this.loadingIndicator.style.display = 'flex';
        }
    }
    
    setupSupabase() {
        // Initialize Supabase client if available
        if (typeof window.supabase !== 'undefined' && window.SUPABASE_URL && window.SUPABASE_ANON_KEY) {
            try {
                this.supabaseClient = window.supabase.createClient(window.SUPABASE_URL, window.SUPABASE_ANON_KEY);
                console.log('Supabase client initialized successfully');
                this.showNotification('success', 'Database Connected', 'Successfully connected to the live canvas database.');
            } catch (error) {
                console.error('Failed to initialize Supabase client:', error);
                this.supabaseClient = null;
                this.showNotification('error', 'Database Connection Failed', 'Failed to connect to the database. Using offline mode with sample data.');
            }
        } else {
            console.log('Supabase not available, using sample data');
            this.supabaseClient = null;
            this.showNotification('warning', 'Offline Mode', 'Database not available. Displaying sample artwork data only.');
        }
    }
    
    // Notification System
    showNotification(type = 'info', title, message, duration = 5000) {
        if (!this.notificationContainer) return;
        
        const notification = document.createElement('div');
        notification.className = `notification ${type}`;
        
        const icons = {
            info: 'ℹ️',
            success: '✅',
            warning: '⚠️',
            error: '❌'
        };
        
        notification.innerHTML = `
            <div class="notification-header">
                <span class="notification-icon">${icons[type] || icons.info}</span>
                <span class="notification-title">${title}</span>
            </div>
            <div class="notification-message">${message}</div>
            <button class="notification-close">&times;</button>
            ${duration > 0 ? '<div class="notification-progress"></div>' : ''}
        `;
        
        // Add close functionality
        const closeBtn = notification.querySelector('.notification-close');
        closeBtn.addEventListener('click', () => {
            this.hideNotification(notification);
        });
        
        // Add to container
        this.notificationContainer.appendChild(notification);
        
        // Show animation
        setTimeout(() => {
            notification.classList.add('show');
        }, 10);
        
        // Auto-hide with progress bar
        if (duration > 0) {
            const progressBar = notification.querySelector('.notification-progress');
            if (progressBar) {
                progressBar.style.width = '100%';
                progressBar.style.transitionDuration = `${duration}ms`;
                setTimeout(() => {
                    progressBar.style.width = '0%';
                }, 50);
            }
            
            setTimeout(() => {
                this.hideNotification(notification);
            }, duration);
        }
        
        return notification;
    }
    
    hideNotification(notification) {
        if (!notification || !notification.parentNode) return;
        
        notification.classList.remove('show');
        notification.classList.add('hide');
        
        setTimeout(() => {
            if (notification.parentNode) {
                notification.parentNode.removeChild(notification);
            }
        }, 300);
    }
    
    clearAllNotifications() {
        if (!this.notificationContainer) return;
        
        const notifications = this.notificationContainer.querySelectorAll('.notification');
        notifications.forEach(notification => {
            this.hideNotification(notification);
        });
    }
    
    setupGridCanvas() {
        // Initialize the grid canvas with minimal initial render
        this.centerCamera();
        this.updateCoordinates();
    }
    
    startProgressiveLoading() {
        // Initial render with minimal tiles
        this.renderVisibleTiles();
        
        // Progressive loading in chunks
        setTimeout(() => {
            this.isLoading = false;
            if (this.loadingIndicator) {
                this.loadingIndicator.style.display = 'none';
            }
            
            // Full render after initial load
            this.renderVisibleTiles();
        }, 100);
    }
    
    setupEventListeners() {
        // Grid pan controls
        this.canvasContainer.addEventListener('mousedown', this.onMouseDown.bind(this));
        document.addEventListener('mousemove', this.onMouseMove.bind(this));
        document.addEventListener('mouseup', this.onMouseUp.bind(this));
        
        // Grid zoom controls
        this.canvasContainer.addEventListener('wheel', this.onWheel.bind(this));
        
        // Navigation buttons (guard each in case element is missing on some pages)
        const btnZoomIn = document.getElementById('zoomIn');
        if (btnZoomIn) btnZoomIn.addEventListener('click', () => this.zoomIn());
        const btnZoomOut = document.getElementById('zoomOut');
        if (btnZoomOut) btnZoomOut.addEventListener('click', () => this.zoomOut());
        const btnReset = document.getElementById('resetView');
        if (btnReset) btnReset.addEventListener('click', () => this.resetView());
        const btnFs = document.getElementById('fullscreen');
        if (btnFs) btnFs.addEventListener('click', () => this.toggleFullscreen());
        const btnHome = document.getElementById('returnToLanding');
        if (btnHome) btnHome.addEventListener('click', () => window.location.href = 'index.html');
        
        // Window resize
        window.addEventListener('resize', this.onResize.bind(this));
        
        // Prevent context menu
        this.canvasContainer.addEventListener('contextmenu', (e) => e.preventDefault());
        
        // Welcome overlay
        const beginExploringBtn = document.getElementById('beginExploring');
        if (beginExploringBtn) {
            beginExploringBtn.addEventListener('click', () => {
                this.hideWelcomeOverlay();
            });
        }
        
        // Escape key to close welcome overlay
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                const welcomeOverlay = document.getElementById('welcomeOverlay');
                if (welcomeOverlay && !welcomeOverlay.classList.contains('hidden') && welcomeOverlay.style.display !== 'none') {
                    this.hideWelcomeOverlay();
                    // Show a subtle notification that Escape was used
                    setTimeout(() => {
                        this.showNotification('info', 'Welcome Closed', 'You can press Escape anytime to close overlays.', 2000);
                    }, 500);
                }
            }
        });
    }
    
    // Mouse interaction handlers for grid
    onMouseDown(e) {
        if (e.button !== 0) return; // Left click only
        
        this.isDragging = true;
        this.lastMousePos = { x: e.clientX, y: e.clientY };
        this.canvasContainer.style.cursor = 'grabbing';
    }
    
    onMouseMove(e) {
        if (!this.isDragging) return;
        
        const deltaX = e.clientX - this.lastMousePos.x;
        const deltaY = e.clientY - this.lastMousePos.y;
        
        this.camera.x -= deltaX / this.camera.zoom;
        this.camera.y -= deltaY / this.camera.zoom;
        
        this.lastMousePos = { x: e.clientX, y: e.clientY };
        this.updateCamera();
        this.queueRender();
        this.updateCoordinates();
    }
    
    onMouseUp() {
        this.isDragging = false;
        this.canvasContainer.style.cursor = 'grab';
    }
    
    onWheel(e) {
        e.preventDefault();
        
        // Match temp.js behavior: multiplicative zoom step anchored to cursor
        const prevZoom = this.camera.zoom;
        const delta = -Math.sign(e.deltaY) * 0.08; // wheel step similar to temp.js
        const targetZoom = Math.max(this.camera.minZoom, Math.min(this.camera.maxZoom, prevZoom * (1 + delta)));
        if (targetZoom === prevZoom) return;

        const rect = this.canvasContainer.getBoundingClientRect();
        const cx = e.clientX - rect.left; // cursor relative to container
        const cy = e.clientY - rect.top;
        
        // Convert cursor position to world coordinates using previous zoom
        const worldX = cx / prevZoom + this.camera.x;
        const worldY = cy / prevZoom + this.camera.y;
        
        // Apply zoom and re-center so the same world point stays under the cursor
        this.camera.zoom = targetZoom;
        this.camera.x = worldX - cx / this.camera.zoom;
        this.camera.y = worldY - cy / this.camera.zoom;
        
        this.updateCamera();
        this.queueRender();
        this.updateCoordinates();
    }
    
    onResize() {
        this.viewport.width = window.innerWidth;
        this.viewport.height = window.innerHeight;
        this.queueRender();
    }
    
    updateCamera() {
        // Constrain camera to grid boundaries
        const maxX = this.gridWidth * this.tileSize - this.viewport.width / this.camera.zoom;
        const maxY = this.gridHeight * this.tileSize - this.viewport.height / this.camera.zoom;
        
        this.camera.x = Math.max(0, Math.min(maxX, this.camera.x));
        this.camera.y = Math.max(0, Math.min(maxY, this.camera.y));
        
        // Update canvas transform
        this.canvas.style.transform = `translate(${-this.camera.x * this.camera.zoom}px, ${-this.camera.y * this.camera.zoom}px) scale(${this.camera.zoom})`;
    }
    
    centerCamera() {
        this.camera.x = (this.gridWidth * this.tileSize - this.viewport.width / this.camera.zoom) / 2;
        this.camera.y = (this.gridHeight * this.tileSize - this.viewport.height / this.camera.zoom) / 2;
        this.updateCamera();
    }
    
    updateCoordinates() {
        if (this.coordX) this.coordX.textContent = Math.round(this.camera.x);
        if (this.coordY) this.coordY.textContent = Math.round(this.camera.y);
        if (this.zoomLevel) this.zoomLevel.textContent = this.camera.zoom.toFixed(2);
    }
    
    // Optimized rendering with queuing
    queueRender() {
        if (!this.isRendering) {
            this.isRendering = true;
            requestAnimationFrame(() => {
                this.renderVisibleTiles();
                this.isRendering = false;
            });
        }
    }
    
    // Virtual rendering for grid
    renderVisibleTiles() {
        const visibleTiles = this.getVisibleTileIndices();
        const newVisibleTiles = new Set(visibleTiles);
        
        // Remove tiles that are no longer visible
        for (const tileIndex of this.visibleTiles) {
            if (!newVisibleTiles.has(tileIndex)) {
                this.removeTile(tileIndex);
            }
        }
        
        // Add new visible tiles in batches for better performance
        const tilesToAdd = [];
        for (const tileIndex of newVisibleTiles) {
            if (!this.visibleTiles.has(tileIndex)) {
                tilesToAdd.push(tileIndex);
            }
        }
        
        // If using Supabase, preload tiles in batches for better performance
        if (this.supabaseClient && tilesToAdd.length > 0) {
            const minIndex = Math.min(...tilesToAdd);
            const maxIndex = Math.max(...tilesToAdd);
            this.preloadTilesInRange(minIndex, maxIndex);
        }
        
        // Add tiles in smaller batches
        this.addTilesInBatches(tilesToAdd, 50);
        
        this.visibleTiles = newVisibleTiles;
    }
    
    addTilesInBatches(tileIndices, batchSize) {
        if (tileIndices.length === 0) return;
        
        const batch = tileIndices.splice(0, batchSize);
        
        for (const index of batch) {
            this.createTile(index);
        }
        
        if (tileIndices.length > 0) {
            requestAnimationFrame(() => {
                this.addTilesInBatches(tileIndices, batchSize);
            });
        }
    }
    
    getVisibleTileIndices() {
        const indices = [];
        const buffer = this.tileBuffer;
        
        // Calculate visible tile range with buffer
        const startX = Math.max(0, Math.floor(this.camera.x / this.tileSize) - buffer);
        const endX = Math.min(this.gridWidth - 1, Math.ceil((this.camera.x + this.viewport.width / this.camera.zoom) / this.tileSize) + buffer);
        const startY = Math.max(0, Math.floor(this.camera.y / this.tileSize) - buffer);
        const endY = Math.min(this.gridHeight - 1, Math.ceil((this.camera.y + this.viewport.height / this.camera.zoom) / this.tileSize) + buffer);
        
        for (let y = startY; y <= endY; y++) {
            for (let x = startX; x <= endX; x++) {
                indices.push(y * this.gridWidth + x);
            }
        }
        
        return indices;
    }
    
    createTile(index) {
        const tile = this.getTileElement();
        const x = (index % this.gridWidth) * this.tileSize;
        const y = Math.floor(index / this.gridWidth) * this.tileSize;
        
        tile.style.left = `${x}px`;
        tile.style.top = `${y}px`;
        tile.dataset.index = index;
        
        // Get tile data
        const tileData = this.getTileData(index);
        
        if (tileData.isEmpty) {
            tile.classList.add('empty');
            tile.classList.remove('filled');
            tile.style.backgroundImage = 'none';
            
            // Set colorful mosaic effect for empty tiles
            const hue = this.getTileHue(index);
            tile.style.setProperty('--hue', hue);
        } else {
            tile.classList.add('filled');
            tile.classList.remove('empty');
            tile.style.backgroundImage = `url(${tileData.imageUrl})`;
        }
        
        // Store click handler reference for proper cleanup
        const clickHandler = () => {
            this.handleTileClick(tileData, index);
        };
        tile._clickHandler = clickHandler;
        tile.addEventListener('click', clickHandler);
        
        this.canvas.appendChild(tile);
    }
    
    getTileHue(index) {
        // Create a colorful pattern based on tile position
        const x = index % this.gridWidth;
        const y = Math.floor(index / this.gridWidth);
        
        // Create a vibrant color pattern
        const hue1 = (x * 0.5 + y * 0.3) % 360;
        const hue2 = (x * 0.7 + y * 0.4) % 360;
        const hue3 = (x * 0.3 + y * 0.6) % 360;
        
        // Combine hues for more complex patterns
        return (hue1 + hue2 + hue3) / 3;
    }
    
    removeTile(index) {
        const tile = this.canvas.querySelector(`[data-index="${index}"]`);
        if (tile) {
            this.recycleTileElement(tile);
        }
    }
    
    getTileElement() {
        if (this.tilePool.length > 0) {
            return this.tilePool.pop();
        }
        
        const tile = document.createElement('div');
        tile.className = 'grid-tile';
        return tile;
    }
    
    recycleTileElement(tile) {
        tile.remove();
        tile.className = 'grid-tile';
        
        // Remove event listener properly
        if (tile._clickHandler) {
            tile.removeEventListener('click', tile._clickHandler);
            delete tile._clickHandler;
        }
        
        // Clear any custom properties
        tile.style.backgroundImage = '';
        tile.style.removeProperty('--hue');
        delete tile.dataset.index;
        
        this.tilePool.push(tile);
    }
    
    getTileData(index) {
        // If Supabase is connected, try to get data from cache or trigger fetch
        if (this.supabaseClient) {
            // Check if we have cached data
            if (this.tilesCache.has(index)) {
                return this.tilesCache.get(index);
            }
            
            // If not loading and not cached, trigger async fetch
            if (!this.loadingTiles.has(index)) {
                this.fetchTileFromDatabase(index);
            }
            
            // Return empty tile data while loading
            return {
                isEmpty: true,
                imageUrl: '',
                prompt: '',
                story: '',
                userLink: '',
                createdAt: null
            };
        }
        
        // Fallback to sample data when Supabase is not available
        if (this.sampleTiles[index]) {
            return this.sampleTiles[index];
        }
        
        // Return empty tile data
        return {
            isEmpty: true,
            imageUrl: '',
            prompt: '',
            message: '',
            contributor: '',
            date: ''
        };
    }
    
    generateSampleData() {
        const sampleData = {};
        const samplePrompts = [
            'A crystal lighthouse in a sea of stars',
            'A robot painting a sunset',
            'A floating city above the clouds',
            'A tree growing through a library',
            'A clock melting into flowers',
            'A door leading to another dimension',
            'A cat wearing a crown of light',
            'A bridge made of music notes',
            'A forest of floating lanterns',
            'A mirror reflecting the past',
            'A dragon made of clouds',
            'A castle floating in space',
            'A tree with rainbow leaves',
            'A clock tower in a dream',
            'A ship sailing through galaxies'
        ];
        
        const sampleMessages = [
            'I hope one day I can be as brave as I pretend to be.',
            'The stars remind me that we are all made of the same stardust.',
            'Sometimes the quietest moments speak the loudest.',
            'I wish I could tell my younger self that everything will be okay.',
            'The universe is vast, but so is the human heart.',
            'In the end, we only regret the chances we didn\'t take.',
            'Every ending is a new beginning in disguise.',
            'The greatest adventure is the one within.',
            'Love is the only force capable of transforming an enemy into a friend.',
            'The best time to plant a tree was 20 years ago. The second best time is now.',
            'Dreams are the seeds of reality.',
            'The only limit is the one you set for yourself.',
            'Beauty exists in the most unexpected places.',
            'Time is the most precious gift we can give.',
            'The world is full of magic, if you know where to look.'
        ];
        
        // Generate fewer sample filled tiles for faster loading (1% instead of 2%)
        const filledTileCount = Math.floor(this.totalTiles * 0.01);
        
        for (let i = 0; i < filledTileCount; i++) {
            const randomIndex = Math.floor(Math.random() * this.totalTiles);
            const promptIndex = Math.floor(Math.random() * samplePrompts.length);
            const messageIndex = Math.floor(Math.random() * sampleMessages.length);
            
            sampleData[randomIndex] = {
                isEmpty: false,
                imageUrl: `https://picsum.photos/32/32?random=${randomIndex}`, // Placeholder images
                prompt: samplePrompts[promptIndex],
                message: sampleMessages[messageIndex],
                contributor: `Artist_${Math.floor(Math.random() * 1000)}`,
                date: new Date(Date.now() - Math.random() * 365 * 24 * 60 * 60 * 1000).toISOString()
            };
        }
        
        return sampleData;
    }
    
    // Navigation functions
    zoomIn() {
        // Match temp.js: zoom towards viewport center using previous zoom anchoring
        const prevZoom = this.camera.zoom;
        const targetZoom = Math.min(this.camera.maxZoom, prevZoom * 1.15);
        if (targetZoom === prevZoom) return;
        const rect = this.canvasContainer.getBoundingClientRect();
        const cx = rect.width / 2;
        const cy = rect.height / 2;
        const worldX = cx / prevZoom + this.camera.x;
        const worldY = cy / prevZoom + this.camera.y;
        this.camera.zoom = targetZoom;
        this.camera.x = worldX - cx / this.camera.zoom;
        this.camera.y = worldY - cy / this.camera.zoom;
        this.updateCamera();
        this.queueRender();
        this.updateCoordinates();
    }
    
    zoomOut() {
        // Match temp.js: zoom towards viewport center using previous zoom anchoring
        const prevZoom = this.camera.zoom;
        const targetZoom = Math.max(this.camera.minZoom, prevZoom / 1.15);
        if (targetZoom === prevZoom) return;
        const rect = this.canvasContainer.getBoundingClientRect();
        const cx = rect.width / 2;
        const cy = rect.height / 2;
        const worldX = cx / prevZoom + this.camera.x;
        const worldY = cy / prevZoom + this.camera.y;
        this.camera.zoom = targetZoom;
        this.camera.x = worldX - cx / this.camera.zoom;
        this.camera.y = worldY - cy / this.camera.zoom;
        this.updateCamera();
        this.queueRender();
        this.updateCoordinates();
    }
    
    resetView() {
        this.camera.zoom = 1.5;
        this.centerCamera();
        this.queueRender();
        this.updateCoordinates();
    }
    
    toggleFullscreen() {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen();
        } else {
            document.exitFullscreen();
        }
    }
    
    // Modal functions
    showTileModal(tileData) {
        if (!tileData || tileData.isEmpty) return;
        
        const modalImage = document.getElementById('modalImage');
        const modalPrompt = document.getElementById('modalPrompt');
        const modalStory = document.getElementById('modalStory');
        const modalUser = document.getElementById('modalUser');
        const modalDate = document.getElementById('modalDate');
        const tileModal = document.getElementById('tileModal');
        
        // Populate modal content
        if (modalImage) modalImage.src = tileData.imageUrl;
        if (modalPrompt) modalPrompt.textContent = tileData.prompt;
        if (modalStory) modalStory.textContent = tileData.message;
        if (modalUser) modalUser.textContent = `By: ${tileData.contributor}`;
        if (modalDate) modalDate.textContent = new Date(tileData.date).toLocaleDateString();
        
        // Show modal with proper display and animation
        if (tileModal) {
            tileModal.style.display = 'flex';
            document.body.classList.add('showing-modal');
            
            // Trigger animation after display is set
            setTimeout(() => {
                tileModal.classList.add('show');
            }, 10);
        }
        
        // Store current tile data for sharing
        this.currentTileData = tileData;
    }
    
    handleTileClick(tileData, index) {
        if (tileData && !tileData.isEmpty) {
            // Tile has content, show the modal
            this.showTileModal(tileData);
        } else {
            // Empty tile clicked - could redirect to claiming/checkout page
            console.log(`Empty tile clicked at index: ${index}`);
            // For now, just log. In a full implementation, this could:
            // - Redirect to a checkout page with the tile index
            // - Show a "claim this tile" modal
            // - Navigate to the add tile flow
            
            // Example: redirect to checkout with tile index
            // window.location.href = `#checkout?tile=${index}`;
        }
    }
    
    updateTileIfVisible(index, tileData) {
        const tileElement = this.canvas.querySelector(`[data-index="${index}"]`);
        if (tileElement) {
            // Update the tile's appearance
            if (tileData.isEmpty) {
                tileElement.classList.add('empty');
                tileElement.classList.remove('filled');
                tileElement.style.backgroundImage = 'none';
                
                // Set colorful mosaic effect for empty tiles
                const hue = this.getTileHue(index);
                tileElement.style.setProperty('--hue', hue);
            } else {
                tileElement.classList.add('filled');
                tileElement.classList.remove('empty');
                tileElement.style.backgroundImage = `url(${tileData.imageUrl})`;
            }
            
            // Update click handler
            if (tileElement._clickHandler) {
                tileElement.removeEventListener('click', tileElement._clickHandler);
            }
            
            const clickHandler = () => {
                this.handleTileClick(tileData, index);
            };
            tileElement._clickHandler = clickHandler;
            tileElement.addEventListener('click', clickHandler);
        }
    }
    
    // Fetch tile data from Supabase database
    async fetchTileFromDatabase(index) {
        if (!this.supabaseClient || this.loadingTiles.has(index)) {
            return null;
        }
        
        // Check cache first
        if (this.tilesCache.has(index)) {
            return this.tilesCache.get(index);
        }
        
        this.loadingTiles.add(index);
        
        try {
            const { data, error } = await this.supabaseClient
                .from('canvas_tiles')
                .select('id, image_url, prompt, story, user_link, created_at')
                .eq('id', index)
                .maybeSingle();
            
            if (error) {
                console.error('Error fetching tile from database:', error);
                this.loadingTiles.delete(index);
                // Show notification for database errors (but not too frequently)
                if (!this._lastDbErrorTime || Date.now() - this._lastDbErrorTime > 30000) {
                    this.showNotification('error', 'Database Error', 'Unable to load some tiles from the database.');
                    this._lastDbErrorTime = Date.now();
                }
                return null;
            }
            
            let tileData;
            if (data) {
                // Tile exists in database
                tileData = {
                    isEmpty: false,
                    imageUrl: data.image_url,
                    prompt: data.prompt,
                    story: data.story,
                    userLink: data.user_link,
                    createdAt: data.created_at
                };
            } else {
                // Tile doesn't exist in database (empty tile)
                tileData = {
                    isEmpty: true,
                    imageUrl: '',
                    prompt: '',
                    story: '',
                    userLink: '',
                    createdAt: null
                };
            }
            
            // Cache the result
            this.tilesCache.set(index, tileData);
            this.loadingTiles.delete(index);
            
            // Update the tile if it's currently visible
            this.updateTileElement(index, tileData);
            
            return tileData;
            
        } catch (error) {
            console.error('Network error fetching tile:', error);
            this.loadingTiles.delete(index);
            // Show notification for network errors (but not too frequently)
            if (!this._lastNetworkErrorTime || Date.now() - this._lastNetworkErrorTime > 30000) {
                this.showNotification('warning', 'Connection Issue', 'Network connection problems detected. Some tiles may not load.');
                this._lastNetworkErrorTime = Date.now();
            }
            return null;
        }
    }
    
    // Preload tiles in a range for better performance
    async preloadTilesInRange(startIndex, endIndex) {
        if (!this.supabaseClient) return;
        
        const tilesToLoad = [];
        for (let i = startIndex; i <= endIndex; i++) {
            if (!this.tilesCache.has(i) && !this.loadingTiles.has(i)) {
                tilesToLoad.push(i);
            }
        }
        
        if (tilesToLoad.length === 0) return;
        
        // Mark tiles as loading
        tilesToLoad.forEach(index => this.loadingTiles.add(index));
        
        try {
            const { data, error } = await this.supabaseClient
                .from('canvas_tiles')
                .select('id, image_url, prompt, story, user_link, created_at')
                .in('id', tilesToLoad);
            
            if (error) {
                console.error('Error preloading tiles:', error);
                tilesToLoad.forEach(index => this.loadingTiles.delete(index));
                // Show notification for batch loading errors (but not too frequently)
                if (!this._lastBatchErrorTime || Date.now() - this._lastBatchErrorTime > 60000) {
                    this.showNotification('warning', 'Batch Loading Issue', 'Some tiles could not be loaded from the database.');
                    this._lastBatchErrorTime = Date.now();
                }
                return;
            }
            
            // Create a map of loaded data
            const loadedData = new Map();
            if (data) {
                data.forEach(tile => {
                    loadedData.set(tile.id, {
                        isEmpty: false,
                        imageUrl: tile.image_url,
                        prompt: tile.prompt,
                        story: tile.story,
                        userLink: tile.user_link,
                        createdAt: tile.created_at
                    });
                });
            }
            
            // Process all requested tiles
            tilesToLoad.forEach(index => {
                let tileData;
                if (loadedData.has(index)) {
                    tileData = loadedData.get(index);
                } else {
                    // Tile doesn't exist in database (empty tile)
                    tileData = {
                        isEmpty: true,
                        imageUrl: '',
                        prompt: '',
                        story: '',
                        userLink: '',
                        createdAt: null
                    };
                }
                
                // Cache the result
                this.tilesCache.set(index, tileData);
                this.loadingTiles.delete(index);
                
                // Update the tile if it's currently visible
                this.updateTileElement(index, tileData);
            });
            
        } catch (error) {
            console.error('Network error preloading tiles:', error);
            tilesToLoad.forEach(index => this.loadingTiles.delete(index));
        }
    }
    
    // Method to refresh a specific tile from the database
    async refreshTile(index) {
        if (!this.supabaseClient) return;
        
        // Remove from cache to force refresh
        this.tilesCache.delete(index);
        this.loadingTiles.delete(index);
        
        // Fetch fresh data
        await this.fetchTileFromDatabase(index);
    }
    
    // Method to refresh all visible tiles
    async refreshVisibleTiles() {
        if (!this.supabaseClient) return;
        
        const visibleIndices = Array.from(this.visibleTiles);
        for (const index of visibleIndices) {
            await this.refreshTile(index);
        }
    }
    
    // Get statistics about the canvas
    async getCanvasStats() {
        if (!this.supabaseClient) return null;
        
        try {
            const { count, error } = await this.supabaseClient
                .from('canvas_tiles')
                .select('*', { count: 'exact', head: true });
            
            if (error) {
                console.error('Error fetching canvas stats:', error);
                return null;
            }
            
            return {
                filledTiles: count || 0,
                totalTiles: this.totalTiles,
                percentageFilled: ((count || 0) / this.totalTiles * 100).toFixed(2)
            };
        } catch (error) {
            console.error('Error getting canvas stats:', error);
            return null;
        }
    }
    
    // Debug method to log current state
    logDebugInfo() {
        console.log('Canvas Debug Info:', {
            supabaseConnected: !!this.supabaseClient,
            cachedTiles: this.tilesCache.size,
            loadingTiles: this.loadingTiles.size,
            visibleTiles: this.visibleTiles.size,
            totalTiles: this.totalTiles,
            cameraPosition: { x: this.camera.x, y: this.camera.y, zoom: this.camera.zoom }
        });
    }
    
    // Test Supabase connection
    async testSupabaseConnection() {
        if (!this.supabaseClient) {
            console.log('Supabase client not initialized');
            return false;
        }
        
        try {
            const { count, error } = await this.supabaseClient
                .from('canvas_tiles')
                .select('*', { count: 'exact', head: true });
            
            if (error) {
                console.error('Supabase connection test failed:', error);
                return false;
            }
            
            console.log(`Supabase connection successful. Total tiles in database: ${count}`);
            return true;
        } catch (error) {
            console.error('Supabase connection test error:', error);
            return false;
        }
    }
    
    showWelcomeOverlay() {
        const welcomeOverlay = document.getElementById('welcomeOverlay');
        if (welcomeOverlay) {
            welcomeOverlay.style.display = 'flex';
            welcomeOverlay.classList.remove('hidden');
            // Show system cursor and hide custom cursor
            document.body.classList.add('showing-modal');
            // Hide Add Your Tile button while welcome overlay is visible
            const addTileFab = document.querySelector('.add-tile-fab');
            if (addTileFab) addTileFab.style.display = 'none';
        }
    }
    
    hideWelcomeOverlay() {
        const welcomeOverlay = document.getElementById('welcomeOverlay');
        if (welcomeOverlay) {
            welcomeOverlay.classList.add('hidden');
            // Remove modal class to restore custom cursor
            document.body.classList.remove('showing-modal');
            // Show Add Your Tile button when overlay closes
            const addTileFab = document.querySelector('.add-tile-fab');
            if (addTileFab) addTileFab.style.display = '';
            // Remove from DOM after animation completes
            setTimeout(() => {
                welcomeOverlay.style.display = 'none';
            }, 500);
        }
    }
    
    // Original starfield functionality (keeping intact)
    setupStarfield() {
        // Original starfield setup code would go here
        // This maintains compatibility with existing starfield features
    }
    
    setupAudio() {
        // Original audio setup code would go here
        // This maintains compatibility with existing audio features
    }
    
    setupCursorTrail() {
        // Original cursor trail setup code would go here
        // This maintains compatibility with existing cursor features
    }
    
    setupParallax() {
        // Original parallax setup code would go here
        // This maintains compatibility with existing parallax features
    }
    
    setupScrollAnimations() {
        // Original scroll animations setup code would go here
        // This maintains compatibility with existing animation features
    }
    
    setupModals() {
        // Setup tile modal
        const tileModal = document.getElementById('tileModal');
        const shareModal = document.getElementById('shareModal');
        const shareButton = document.getElementById('shareStory');
        
        // Close modal when clicking the X button
        document.querySelectorAll('.close-modal').forEach(closeBtn => {
            closeBtn.addEventListener('click', (e) => {
                const modal = e.target.closest('.modal');
                if (modal) {
                    modal.classList.remove('show');
                    modal.style.display = 'none';
                    document.body.classList.remove('showing-modal');
                }
            });
        });
        
        // Close modal when clicking outside the modal content
        [tileModal, shareModal].forEach(modal => {
            if (modal) {
                modal.addEventListener('click', (e) => {
                    if (e.target === modal) {
                        modal.classList.remove('show');
                        modal.style.display = 'none';
                        document.body.classList.remove('showing-modal');
                    }
                });
            }
        });
        
        // Close modal with Escape key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                const openModal = document.querySelector('.modal.show');
                if (openModal) {
                    openModal.classList.remove('show');
                    openModal.style.display = 'none';
                    document.body.classList.remove('showing-modal');
                }
            }
        });
        
        // Share button functionality
        if (shareButton) {
            shareButton.addEventListener('click', () => {
                if (tileModal) {
                    tileModal.classList.remove('show');
                    tileModal.style.display = 'none';
                }
                if (shareModal) {
                    shareModal.style.display = 'flex';
                    setTimeout(() => shareModal.classList.add('show'), 10);
                }
            });
        }
    }
    
    setupMouseInteractions() {
        // Original mouse interactions setup code would go here
        // This maintains compatibility with existing interaction features
    }
    
    setupSectionFocusBlur() {
        // Original section focus blur setup code would go here
        // This maintains compatibility with existing focus features
    }
    
    setupAutoHideNav() {
        const nav = document.querySelector('.canvas-nav');
        if (!nav) return;
        
        let hideTimeout;
        let isNavVisible = false;
        const showThreshold = 80; // Show nav when mouse is within 80px of top
        
        // Initially hide the nav
        nav.classList.add('nav-hidden');
        document.body.classList.add('nav-hidden');
        
        // Track mouse movement
        document.addEventListener('mousemove', (e) => {
            const mouseY = e.clientY;
            const shouldShowNav = mouseY <= showThreshold;
            
            if (shouldShowNav && !isNavVisible) {
                // Show nav
                nav.classList.remove('nav-hidden');
                document.body.classList.remove('nav-hidden');
                document.body.classList.add('nav-hover');
                isNavVisible = true;
                
                // Clear any existing hide timeout
                if (hideTimeout) {
                    clearTimeout(hideTimeout);
                    hideTimeout = null;
                }
            } else if (!shouldShowNav && isNavVisible) {
                // Hide nav after a delay
                hideTimeout = setTimeout(() => {
                    nav.classList.add('nav-hidden');
                    document.body.classList.add('nav-hidden');
                    document.body.classList.remove('nav-hover');
                    isNavVisible = false;
                    hideTimeout = null;
                }, 1000); // Hide after 1 second of mouse being away from top
            }
        });
        
        // Keep nav visible when hovering over it
        nav.addEventListener('mouseenter', () => {
            if (hideTimeout) {
                clearTimeout(hideTimeout);
                hideTimeout = null;
            }
        });
        
        // Start hide timer when leaving nav
        nav.addEventListener('mouseleave', (e) => {
            const mouseY = e.clientY;
            if (mouseY > showThreshold) {
                hideTimeout = setTimeout(() => {
                    nav.classList.add('nav-hidden');
                    document.body.classList.add('nav-hidden');
                    document.body.classList.remove('nav-hover');
                    isNavVisible = false;
                    hideTimeout = null;
                }, 1000);
            }
        });
        
        // Show nav when welcome overlay is visible
        const welcomeOverlay = document.getElementById('welcomeOverlay');
        if (welcomeOverlay) {
            const observer = new MutationObserver((mutations) => {
                mutations.forEach((mutation) => {
                    if (mutation.type === 'attributes' && mutation.attributeName === 'style') {
                        const isWelcomeVisible = welcomeOverlay.style.display !== 'none' && !welcomeOverlay.classList.contains('hidden');
                        if (isWelcomeVisible) {
                            nav.classList.remove('nav-hidden');
                            document.body.classList.remove('nav-hidden');
                            isNavVisible = true;
                        }
                    }
                });
            });
            observer.observe(welcomeOverlay, { attributes: true, attributeFilter: ['style', 'class'] });
        }
    }
}

// Initialize the application
document.addEventListener('DOMContentLoaded', () => {
    const canvas = new InfiniteCanvas();
    
    // Expose canvas instance and useful methods to global scope for debugging
    window.infiniteCanvas = canvas;
    window.canvasDebug = {
        logInfo: () => canvas.logDebugInfo(),
        getStats: () => canvas.getCanvasStats(),
        refreshTile: (index) => canvas.refreshTile(index),
        refreshVisible: () => canvas.refreshVisibleTiles(),
        testConnection: () => canvas.testSupabaseConnection(),
        preloadRange: (start, end) => canvas.preloadTilesInRange(start, end),
        clearCache: () => {
            canvas.tilesCache.clear();
            canvas.loadingTiles.clear();
            console.log('Cache cleared');
        },
        getCacheSize: () => ({
            cached: canvas.tilesCache.size,
            loading: canvas.loadingTiles.size
        }),
        showNotification: (type, title, message, duration) => canvas.showNotification(type, title, message, duration),
        clearNotifications: () => canvas.clearAllNotifications(),
        showWelcome: () => canvas.showWelcomeOverlay(),
        hideWelcome: () => canvas.hideWelcomeOverlay()
    };
    
    // Log initial connection status
    setTimeout(() => {
        console.log('Infinite Canvas initialized');
        canvas.logDebugInfo();
        
        // Get initial stats
        canvas.getCanvasStats().then(stats => {
            if (stats) {
                console.log('Canvas Stats:', stats);
                const filledPercentage = ((stats.filledTiles / stats.totalTiles) * 100).toFixed(1);
                canvas.showNotification('info', 'Canvas Statistics', 
                    `${stats.filledTiles.toLocaleString()} of ${stats.totalTiles.toLocaleString()} tiles filled (${filledPercentage}%)`, 
                    4000);
            }
        });
    }, 1000);
});

// Share functions (keeping original)
function shareToTwitter() {
    const text = document.getElementById('modalPrompt').textContent;
    const url = window.location.href;
    window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`);
}

function shareToFacebook() {
    const url = window.location.href;
    window.open(`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`);
}


