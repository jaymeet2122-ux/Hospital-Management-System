// =====================================
// 3D HOSPITAL MANAGEMENT SYSTEM ENGINE
// Multi-instance Three.js 3D environment
// for the entire hospital management portal.
// =====================================

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

// Instance registry: containerId -> instance state
const instances = new Map();

function getInstance(containerId) {
    return instances.get(containerId);
}

function createInstance(containerId, el) {
    const width = el.clientWidth || window.innerWidth;
    const height = el.clientHeight || (containerId === 'dashboard-3d-container' ? 420 : 700);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a162b);
    scene.fog = new THREE.FogExp2(0x1a162b, 0.015);

    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 300);
    camera.position.set(0, 22, 28);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    el.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 10;
    controls.maxDistance = 65;
    controls.maxPolarAngle = Math.PI / 2.05;
    controls.autoRotateSpeed = 0.8;

    // Lighting
    scene.add(new THREE.AmbientLight(0xdcd6e8, 0.9));

    const mainLight = new THREE.DirectionalLight(0xffffff, 1.4);
    mainLight.position.set(15, 30, 20);
    mainLight.castShadow = true;
    mainLight.shadow.mapSize.set(2048, 2048);
    scene.add(mainLight);

    const cyanLight = new THREE.PointLight(0xa8f0d0, 2, 40);
    cyanLight.position.set(-15, 10, -10);
    scene.add(cyanLight);

    const purpleLight = new THREE.PointLight(0xb1f4d6, 2, 40);
    purpleLight.position.set(15, 10, 15);
    scene.add(purpleLight);

    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();
    let hoveredObject = null;
    let animationId = null;
    let autoRotate = false;
    let moduleNodes = [];

    // Base floor (common to both views)
    const baseSlab = new THREE.Mesh(
        new THREE.CylinderGeometry(18, 19, 0.8, 64),
        new THREE.MeshStandardMaterial({ color: 0x261b49, roughness: 0.3, metalness: 0.2 })
    );
    baseSlab.position.y = -0.4;
    baseSlab.receiveShadow = true;
    scene.add(baseSlab);

    const floorMesh = new THREE.GridHelper(100, 50, 0x513b89, 0x2e2350);
    floorMesh.position.y = -0.8;
    scene.add(floorMesh);

    const instance = {
        containerId,
        el,
        scene,
        camera,
        renderer,
        controls,
        raycaster,
        mouse,
        hoveredObject,
        animationId,
        autoRotate,
        moduleNodes,
        width,
        height,
        baseSlab,
        floorMesh,
        tooltipEl: document.getElementById('floorplan-tooltip'),
        loadingEl: containerId === 'floorplan-container' ? document.getElementById('floorplan-loading') : null,
        isDashboard: containerId === 'dashboard-3d-container',
        viewType: getViewType(containerId)
    };

    instances.set(containerId, instance);

    // Build view-specific content
    refreshFloorplan(containerId);

    // Event listeners
    renderer.domElement.addEventListener('pointermove', (e) => onPointerMove(instance, e));
    renderer.domElement.addEventListener('pointerdown', (e) => onPointerDown(instance, e));
    renderer.domElement.addEventListener('pointerleave', () => onPointerLeave(instance));
    window.addEventListener('resize', () => onResize(instance));

    animate(instance);
    return instance;
}

function getViewType(containerId) {
    if (containerId.includes('dashboard')) return 'dashboard';
    if (containerId.includes('patients')) return 'patients';
    if (containerId.includes('doctors')) return 'doctors';
    if (containerId.includes('appointments')) return 'appointments';
    if (containerId.includes('rooms')) return 'rooms';
    if (containerId.includes('billing')) return 'billing';
    if (containerId.includes('floorplan')) return 'rooms';
    return 'dashboard';
}

function buildDashboardCampus(instance) {
    // 5 Module Islands + Central Hub (campus overview)
    const modules = [
        { id: 'patients', name: 'Patient Management', color: 0x25a879, icon: '♙', angle: 0, desc: 'Register and manage patient records.' },
        { id: 'doctors', name: 'Doctor Management', color: 0x5267cb, icon: '⚕', angle: (Math.PI * 2) / 5, desc: 'Manage doctor information & specialties.' },
        { id: 'appointments', name: 'Appointments', color: 0x7955bb, icon: '▣', angle: (Math.PI * 2 * 2) / 5, desc: 'Schedule & manage patient appointments.' },
        { id: 'rooms', name: 'Room Management', color: 0xd88739, icon: '▤', angle: (Math.PI * 2 * 3) / 5, desc: 'Room allocation & 3D floor plan.' },
        { id: 'billing', name: 'Billing Portal', color: 0xe74c3c, icon: '₹', angle: (Math.PI * 2 * 4) / 5, desc: 'Generate bills & payment tracking.' }
    ];

    const radius = 10;
    instance.moduleNodes = [];

    modules.forEach(mod => {
        const x = Math.cos(mod.angle) * radius;
        const z = Math.sin(mod.angle) * radius;

        const group = new THREE.Group();
        group.position.set(x, 0, z);

        // Platform base
        const platform = new THREE.Mesh(
            new THREE.CylinderGeometry(3.5, 3.8, 0.4, 32),
            new THREE.MeshStandardMaterial({ color: 0x322354, roughness: 0.4, metalness: 0.3 })
        );
        platform.castShadow = true;
        platform.receiveShadow = true;
        group.add(platform);

        // Module monolith
        const height = 3.5;
        const monolith = new THREE.Mesh(
            new THREE.BoxGeometry(2.6, height, 2.6),
            new THREE.MeshStandardMaterial({
                color: mod.color,
                roughness: 0.2,
                metalness: 0.8,
                emissive: mod.color,
                emissiveIntensity: 0.25,
                transparent: true,
                opacity: 0.92
            })
        );
        monolith.position.y = height / 2 + 0.2;
        monolith.castShadow = true;
        monolith.receiveShadow = true;
        group.add(monolith);

        // Edges
        const edges = new THREE.LineSegments(
            new THREE.EdgesGeometry(monolith.geometry),
            new THREE.LineBasicMaterial({ color: 0xa8f0d0 })
        );
        edges.position.copy(monolith.position);
        group.add(edges);

        // Floating ring
        const ring = new THREE.Mesh(
            new THREE.TorusGeometry(2.2, 0.08, 16, 64),
            new THREE.MeshBasicMaterial({ color: 0xa8f0d0 })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.y = height + 0.8;
        group.add(ring);

        group.userData = { module: mod, monolith, ring };
        instance.scene.add(group);
        instance.moduleNodes.push(group);
    });

    // Central Hospital Core
    const coreGroup = new THREE.Group();
    const corePillar = new THREE.Mesh(
        new THREE.CylinderGeometry(2.2, 2.6, 5, 32),
        new THREE.MeshStandardMaterial({
            color: 0x34245f,
            roughness: 0.3,
            metalness: 0.9,
            emissive: 0x513b89,
            emissiveIntensity: 0.4
        })
    );
    corePillar.position.y = 2.5;
    corePillar.castShadow = true;
    coreGroup.add(corePillar);

    const topSphere = new THREE.Mesh(
        new THREE.SphereGeometry(1.8, 32, 32),
        new THREE.MeshStandardMaterial({
            color: 0xa8f0d0,
            roughness: 0.1,
            metalness: 0.9,
            emissive: 0xa8f0d0,
            emissiveIntensity: 0.6,
            wireframe: true
        })
    );
    topSphere.position.y = 6.2;
    coreGroup.add(topSphere);

    coreGroup.userData = { module: { id: 'dashboard', name: 'MedCare Central Hub', desc: 'Hospital Overview & Analytics' }, isCore: true, topSphere };
    instance.scene.add(coreGroup);
    instance.moduleNodes.push(coreGroup);

    // Adjust camera for dashboard view
    instance.camera.position.set(0, 18, 24);
    instance.controls.target.set(0, 1, 0);
    instance.controls.update();
}

function buildFloorplanRooms(instance) {
    // Load live room data and build detailed room visualization
    loadLiveRoomData(instance);
}

async function loadLiveRoomData(instance) {
    const loading = instance.loadingEl;
    if (loading) loading.style.display = 'flex';

    try {
        const res = await fetch('/api/rooms');
        if (res.ok) {
            const data = await res.json();
            const rooms = Array.isArray(data) ? data : (data.rooms || []);
            buildRoomVisualization(instance, rooms);
        }
    } catch (e) {
        console.error('Failed to load room data:', e);
        buildRoomVisualization(instance, []); // Fallback to empty
    } finally {
        if (loading) loading.style.display = 'none';
    }
}

function buildRoomVisualization(instance, rooms) {
    // Clear existing room meshes (keep baseSlab, floorMesh)
    instance.moduleNodes.forEach(node => {
        instance.scene.remove(node);
        disposeNode(node);
    });
    instance.moduleNodes = [];

    if (rooms.length === 0) {
        // Create default demo rooms if no data
        createDemoRooms(instance);
        return;
    }

    // Room type colors
    const typeColors = {
        'ICU': 0xf39c12,
        'Emergency': 0x9b59b6,
        'Private': 0x3498db,
        'General': 0x95a5a6
    };

    const occupiedColor = 0xe74c3c;
    const availableColor = 0x2ecc71;

    // Arrange rooms in a grid
    const cols = Math.ceil(Math.sqrt(rooms.length));
    const spacing = 5;
    const startX = -((cols - 1) * spacing) / 2;
    const startZ = -((cols - 1) * spacing) / 2;

    rooms.forEach((room, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const x = startX + col * spacing;
        const z = startZ + row * spacing;

        const isOccupied = room.patientId && room.patientId > 0;
        const roomColor = typeColors[room.type] || typeColors.General;
        const statusColor = isOccupied ? occupiedColor : availableColor;

        const group = new THREE.Group();
        group.position.set(x, 0, z);

        // Room floor tile
        const tile = new THREE.Mesh(
            new THREE.BoxGeometry(4, 0.3, 4),
            new THREE.MeshStandardMaterial({ color: 0x2d234e, roughness: 0.5, metalness: 0.2 })
        );
        tile.position.y = 0.15;
        tile.receiveShadow = true;
        group.add(tile);

        // Room walls (box)
        const wallHeight = 3;
        const walls = new THREE.Mesh(
            new THREE.BoxGeometry(3.5, wallHeight, 3.5),
            new THREE.MeshStandardMaterial({
                color: roomColor,
                roughness: 0.3,
                metalness: 0.4,
                transparent: true,
                opacity: 0.85
            })
        );
        walls.position.y = wallHeight / 2 + 0.15;
        walls.castShadow = true;
        walls.receiveShadow = true;
        group.add(walls);

        // Status indicator on top
        const indicator = new THREE.Mesh(
            new THREE.CylinderGeometry(0.5, 0.5, 0.3, 16),
            new THREE.MeshStandardMaterial({
                color: statusColor,
                emissive: statusColor,
                emissiveIntensity: 0.5
            })
        );
        indicator.position.y = wallHeight + 0.3;
        group.add(indicator);

        // Room number label (sprite)
        const label = createTextSprite(`Room ${room.roomNumber}`, roomColor);
        label.position.set(0, wallHeight + 1.2, 0);
        group.add(label);

        // Type label
        const typeLabel = createTextSprite(room.type, 0xa8f0d0, 0.7);
        typeLabel.position.set(0, wallHeight + 0.7, 0);
        group.add(typeLabel);

        group.userData = { room, walls, indicator, isOccupied };
        instance.scene.add(group);
        instance.moduleNodes.push(group);
    });

    // Adjust camera for floorplan view
    instance.camera.position.set(0, 22, 28);
    instance.controls.target.set(0, 0, 0);
    instance.controls.update();
}

function createDemoRooms(instance) {
    const demoRooms = [
        { id: 1, roomNumber: 101, type: 'ICU', patientId: 1 },
        { id: 2, roomNumber: 102, type: 'ICU', patientId: 0 },
        { id: 3, roomNumber: 201, type: 'Emergency', patientId: 2 },
        { id: 4, roomNumber: 202, type: 'Emergency', patientId: 0 },
        { id: 5, roomNumber: 301, type: 'Private', patientId: 3 },
        { id: 6, roomNumber: 302, type: 'Private', patientId: 0 },
        { id: 7, roomNumber: 401, type: 'General', patientId: 4 },
        { id: 8, roomNumber: 402, type: 'General', patientId: 0 },
        { id: 9, roomNumber: 403, type: 'General', patientId: 5 },
        { id: 10, roomNumber: 404, type: 'General', patientId: 0 },
    ];
    buildRoomVisualization(instance, demoRooms);
}

function createTextSprite(text, color, scale = 1) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    canvas.width = 256;
    canvas.height = 64;
    ctx.font = 'bold 32px DM Sans, sans-serif';
    ctx.fillStyle = '#' + color.toString(16).padStart(6, '0');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 128, 32);

    const texture = new THREE.CanvasTexture(canvas);
    texture.needsUpdate = true;

    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(4 * scale, 1 * scale, 1);
    return sprite;
}

function disposeNode(node) {
    node.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
            if (Array.isArray(obj.material)) {
                obj.material.forEach(m => m.dispose());
            } else {
                obj.material.dispose();
            }
        }
    });
}

export function initFloorplan(customContainerId) {
    const containerId = customContainerId || 'floorplan-container';
    const el = document.getElementById(containerId);
    if (!el) {
        console.warn(`Container #${containerId} not found`);
        return;
    }

    let instance = getInstance(containerId);
    if (instance) {
        onResize(instance);
        return instance;
    }

    try {
        instance = createInstance(containerId, el);
        return instance;
    } catch (err) {
        console.error(`3D World init failed for ${containerId}:`, err);
    }
}

export function refreshFloorplan(customContainerId) {
    const containerId = customContainerId || 'floorplan-container';
    const instance = getInstance(containerId);
    if (!instance) { initFloorplan(containerId); return; }
    if (!instance.isDashboard) {
        loadLiveRoomData(instance);
    }
}

export function resetCamera(customContainerId) {
    const containerId = customContainerId || 'floorplan-container';
    const instance = getInstance(containerId);
    if (!instance) return;
    if (instance.isDashboard) {
        instance.camera.position.set(0, 18, 24);
        instance.controls.target.set(0, 1, 0);
    } else {
        instance.camera.position.set(0, 22, 28);
        instance.controls.target.set(0, 0, 0);
    }
    instance.controls.update();
}

export function toggleLabels() {
    // Labels handled via sprites - could toggle visibility here
}

export function toggleOccupancy() {
    // Could toggle occupancy indicators
}

export function toggleAutoRotate(customContainerId) {
    const containerId = customContainerId || 'floorplan-container';
    const instance = getInstance(containerId);
    if (!instance) return;
    instance.autoRotate = document.getElementById('autoRotate')?.checked ?? false;
    if (instance.controls) instance.controls.autoRotate = instance.autoRotate;
}

function animate(instance) {
    instance.animationId = requestAnimationFrame(() => animate(instance));
    instance.controls.update();

    if (instance.autoRotate && instance.controls) {
        instance.controls.autoRotate = true;
    }

    // Rotate rings & core sphere for dashboard
    if (instance.isDashboard) {
        const time = Date.now() * 0.001;
        instance.moduleNodes.forEach((node, i) => {
            if (node.userData.ring) {
                node.userData.ring.rotation.z = time * (i % 2 === 0 ? 1 : -1);
            }
            if (node.userData.isCore && node.userData.topSphere) {
                node.userData.topSphere.rotation.y = time * 0.5;
            }
        });
    }

    // Animate appointments
    if (instance.viewType === 'appointments') {
        const time = Date.now() * 0.002;
        instance.moduleNodes.forEach((node, i) => {
            if (node.userData.sphere) {
                node.userData.sphere.position.y = 2 + Math.sin(time + i) * 0.5;
            }
        });
    }

    instance.renderer.render(instance.scene, instance.camera);
}

function onPointerMove(instance, event) {
    const rect = instance.renderer.domElement.getBoundingClientRect();
    instance.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    instance.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

    instance.raycaster.setFromCamera(instance.mouse, instance.camera);
    const intersects = instance.raycaster.intersectObjects(instance.scene.children, true);

    let foundGroup = null;
    for (let hit of intersects) {
        let obj = hit.object;
        while (obj && !obj.userData?.module && !obj.userData?.room && obj.parent && obj !== instance.scene) {
            obj = obj.parent;
        }
        if (obj && (obj.userData?.module || obj.userData?.room)) {
            foundGroup = obj;
            break;
        }
    }

    if (foundGroup) {
        if (instance.hoveredObject !== foundGroup) {
            if (instance.hoveredObject) {
                resetHover(instance.hoveredObject);
            }
            instance.hoveredObject = foundGroup;
            highlightHover(foundGroup);
        }
        instance.renderer.domElement.style.cursor = 'pointer';
        if (instance.tooltipEl) {
            if (foundGroup.userData.module) showTooltip(instance, foundGroup.userData.module, event, rect);
            else if (foundGroup.userData.room) showRoomTooltip(instance, foundGroup.userData.room, foundGroup.userData.isOccupied, event, rect);
            else if (foundGroup.userData.patient) showPatientTooltip(instance, foundGroup.userData.patient, event, rect);
            else if (foundGroup.userData.doctor) showDoctorTooltip(instance, foundGroup.userData.doctor, event, rect);
            else if (foundGroup.userData.appointment) showAppointmentTooltip(instance, foundGroup.userData.appointment, event, rect);
            else if (foundGroup.userData.bill) showBillTooltip(instance, foundGroup.userData.bill, event, rect);
        }
    } else {
        if (instance.hoveredObject) {
            resetHover(instance.hoveredObject);
            instance.hoveredObject = null;
        }
        instance.renderer.domElement.style.cursor = 'grab';
        if (instance.tooltipEl) hideTooltip(instance);
    }
}

function highlightHover(group) {
    if (group.userData.monolith) {
        group.userData.monolith.material.emissiveIntensity = 0.7;
    }
    if (group.userData.walls) {
        group.userData.walls.material.emissiveIntensity = 0.5;
        group.userData.walls.material.emissive = group.userData.walls.material.color;
    }
    if (group.userData.indicator) {
        group.userData.indicator.scale.set(1.3, 1, 1.3);
    }
}

function resetHover(group) {
    if (group.userData.monolith) {
        group.userData.monolith.material.emissiveIntensity = 0.25;
    }
    if (group.userData.walls) {
        group.userData.walls.material.emissiveIntensity = 0;
    }
    if (group.userData.indicator) {
        group.userData.indicator.scale.set(1, 1, 1);
    }
}

function onPointerDown(instance, event) {
    if (!instance.hoveredObject) return;

    if (instance.hoveredObject.userData.module) {
        const modId = instance.hoveredObject.userData.module.id;
        if (typeof window.openSection === 'function') {
            window.openSection(modId);
        }
    } else if (instance.hoveredObject.userData.room) {
        // Could open room detail modal
        console.log('Room clicked:', instance.hoveredObject.userData.room);
    }
}

function onPointerLeave(instance) {
    if (instance.hoveredObject) {
        resetHover(instance.hoveredObject);
        instance.hoveredObject = null;
    }
    if (instance.tooltipEl) hideTooltip(instance);
}

function showTooltip(instance, mod, event, rect) {
    const tip = instance.tooltipEl;
    if (!tip) return;

    tip.innerHTML = `
        <h4>${mod.icon || '✚'} ${mod.name}</h4>
        <div class="tooltip-row"><span class="tooltip-label">Description</span><span class="tooltip-value">${mod.desc}</span></div>
        <div class="tooltip-row" style="color: var(--mint); text-align: center; margin-top: 8px;">Click to Enter Module ↗</div>
    `;
    tip.style.display = 'block';

    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    let left = x + 16, top = y + 16;
    if (left + tip.offsetWidth > rect.width) left = x - tip.offsetWidth - 16;
    if (top + tip.offsetHeight > rect.height) top = y - tip.offsetHeight - 16;
    tip.style.left = Math.max(8, left) + 'px';
    tip.style.top = Math.max(8, top) + 'px';
}

function showRoomTooltip(instance, room, isOccupied, event, rect) {
    const tip = instance.tooltipEl;
    if (!tip) return;

    const statusClass = isOccupied ? 'status-occupied' : 'status-available';
    const statusText = isOccupied ? 'Occupied' : 'Available';

    tip.innerHTML = `
        <h4>Room ${room.roomNumber}</h4>
        <div class="tooltip-row"><span class="tooltip-label">Type</span><span class="tooltip-value">${room.type}</span></div>
        <div class="tooltip-row"><span class="tooltip-label">Daily Charges</span><span class="tooltip-value">₹${room.chargesPerDay || 0}</span></div>
        <div class="tooltip-row"><span class="tooltip-label">Status</span><span class="tooltip-value ${statusClass}">${statusText}</span></div>
        ${isOccupied ? `<div class="tooltip-row"><span class="tooltip-label">Patient ID</span><span class="tooltip-value">${room.patientId || room.patientID}</span></div>` : ''}
    `;
    updateTooltipPos(tip, event, rect);
}

function showPatientTooltip(instance, p, event, rect) {
    const tip = instance.tooltipEl;
    if (!tip) return;
    tip.innerHTML = `
        <h4>${p.name}</h4>
        <div class="tooltip-row"><span class="tooltip-label">ID</span><span class="tooltip-value">${p.patientID}</span></div>
        <div class="tooltip-row"><span class="tooltip-label">Age/Gender</span><span class="tooltip-value">${p.age} / ${p.gender}</span></div>
        <div class="tooltip-row"><span class="tooltip-label">Diagnosis</span><span class="tooltip-value">${p.diagnosis}</span></div>
    `;
    updateTooltipPos(tip, event, rect);
}

function showDoctorTooltip(instance, d, event, rect) {
    const tip = instance.tooltipEl;
    if (!tip) return;
    tip.innerHTML = `
        <h4>Dr. ${d.name}</h4>
        <div class="tooltip-row"><span class="tooltip-label">Specialty</span><span class="tooltip-value">${d.specialization}</span></div>
        <div class="tooltip-row"><span class="tooltip-label">Experience</span><span class="tooltip-value">${d.experience} Years</span></div>
        <div class="tooltip-row"><span class="tooltip-label">Phone</span><span class="tooltip-value">${d.phone}</span></div>
    `;
    updateTooltipPos(tip, event, rect);
}

function showAppointmentTooltip(instance, a, event, rect) {
    const tip = instance.tooltipEl;
    if (!tip) return;
    tip.innerHTML = `
        <h4>Appointment #${a.appointmentID}</h4>
        <div class="tooltip-row"><span class="tooltip-label">Patient ID</span><span class="tooltip-value">${a.patientID}</span></div>
        <div class="tooltip-row"><span class="tooltip-label">Date/Time</span><span class="tooltip-value">${a.date} ${a.time}</span></div>
        <div class="tooltip-row"><span class="tooltip-label">Status</span><span class="tooltip-value">${a.status}</span></div>
    `;
    updateTooltipPos(tip, event, rect);
}

function showBillTooltip(instance, b, event, rect) {
    const tip = instance.tooltipEl;
    if (!tip) return;
    tip.innerHTML = `
        <h4>Bill #${b.billID}</h4>
        <div class="tooltip-row"><span class="tooltip-label">Total</span><span class="tooltip-value">₹${b.totalAmount}</span></div>
        <div class="tooltip-row"><span class="tooltip-label">Status</span><span class="tooltip-value">${b.paymentStatus}</span></div>
    `;
    updateTooltipPos(tip, event, rect);
}

function updateTooltipPos(tip, event, rect) {
    tip.style.display = 'block';
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    let left = x + 16, top = y + 16;
    if (left + tip.offsetWidth > rect.width) left = x - tip.offsetWidth - 16;
    if (top + tip.offsetHeight > rect.height) top = y - tip.offsetHeight - 16;
    tip.style.left = Math.max(8, left) + 'px';
    tip.style.top = Math.max(8, top) + 'px';
}

function hideTooltip(instance) {
    const tip = instance.tooltipEl;
    if (tip) tip.style.display = 'none';
}

function onResize(instance) {
    if (!instance.el || !instance.renderer) return;
    const width = instance.el.clientWidth || window.innerWidth;
    const height = instance.el.clientHeight || (instance.isDashboard ? 420 : 700);
    instance.camera.aspect = width / height;
    instance.camera.updateProjectionMatrix();
    instance.renderer.setSize(width, height);
    instance.width = width;
    instance.height = height;
}

export function setFloorplanActive(active, customContainerId) {
    const containerId = customContainerId || 'floorplan-container';
    const instance = getInstance(containerId);
    if (!instance) return;
    if (active) {
        if (instance.animationId === null) animate(instance);
        onResize(instance);
    } else if (instance.animationId !== null) {
        cancelAnimationFrame(instance.animationId);
        instance.animationId = null;
    }
}

// Cleanup function for when container is removed
export function destroyFloorplan(customContainerId) {
    const containerId = customContainerId || 'floorplan-container';
    const instance = getInstance(containerId);
    if (!instance) return;

    if (instance.animationId !== null) {
        cancelAnimationFrame(instance.animationId);
    }

    instance.moduleNodes.forEach(node => disposeNode(node));
    instance.scene.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
            if (Array.isArray(obj.material)) obj.material.forEach(m => m.dispose());
            else obj.material.dispose();
        }
    });

    instance.renderer.dispose();
    instance.renderer.domElement.remove();
    instances.delete(containerId);
}