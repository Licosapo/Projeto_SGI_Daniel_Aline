
import * as THREE from 'https://esm.sh/three@0.160.0';

import { OrbitControls } from
    'https://esm.sh/three@0.160.0/examples/jsm/controls/OrbitControls.js';

import { GLTFLoader } from
    'https://esm.sh/three@0.160.0/examples/jsm/loaders/GLTFLoader.js';


// HTML ELEMENTS

const modelContainer = document.getElementById('model-3d-container');
const status = document.getElementById('model-3d-status');


// SELECTED PRODUCT

const params = new URLSearchParams(window.location.search);

const modelKey = params.get('model') || 'metro-one';


// BLENDER MODEL PATHS

const modelPaths = {
    'metro-one': '../models/metro-one.glb',
    'metro-plus': '../models/metro-plus.glb',
    'metro-max': '../models/metro-max.glb'
};

// THREE.JS VARIABLES

let renderer = null;
let scene = null;
let camera = null;
let controls = null;

let loaded = false;
let loading = false;
let animationId = null;


// RESIZE VIEWER

function resizeViewer() {

    if (!renderer || !camera) return;

    const width = modelContainer.clientWidth;
    const height = modelContainer.clientHeight;

    if (!width || !height) return;

    renderer.setSize(width, height);

    camera.aspect = width / height;

    camera.updateProjectionMatrix();

}


// LOAD BLENDER MODEL

function loadModel() {

    if (loaded || loading) return;

    loading = true;

    const modelPath =
        modelPaths[modelKey] || modelPaths['metro-one'];


    status.hidden = false;
    status.textContent = 'Loading 3D model...';


    // SCENE

    scene = new THREE.Scene();

    scene.background = new THREE.Color('#eef0ec');


    // CAMERA

    camera = new THREE.PerspectiveCamera(
        35,
        1,
        0.1,
        1000
    );

    camera.position.set(4, 2.5, 5);


    // RENDERER

    try {

        renderer = new THREE.WebGLRenderer({
            antialias: true,
            alpha: false
        });

    } catch (error) {

        console.error('WebGL is not available:', error);

        status.textContent =
            'Your browser does not support WebGL.';

        loading = false;

        return;

    }


    renderer.setPixelRatio(
        Math.min(window.devicePixelRatio, 2)
    );

    renderer.outputColorSpace = THREE.SRGBColorSpace;

    renderer.setSize(
        modelContainer.clientWidth,
        modelContainer.clientHeight
    );

    modelContainer.appendChild(renderer.domElement);


    // LIGHTING

    const ambientLight = new THREE.HemisphereLight(
        0xffffff,
        0x777777,
        2
    );

    scene.add(ambientLight);


    const directionalLight = new THREE.DirectionalLight(
        0xffffff,
        2.2
    );

    directionalLight.position.set(4, 7, 5);

    scene.add(directionalLight);


    // ORBIT CONTROLS

    controls = new OrbitControls(
        camera,
        renderer.domElement
    );

    controls.enableDamping = true;

    controls.dampingFactor = 0.06;

    controls.enableZoom = true;

    controls.enablePan = false;

    controls.target.set(0, 0, 0);


    // LOAD GLB

    const loader = new GLTFLoader();

    loader.load(

        modelPath,

        function (gltf) {

            const model = gltf.scene;


            // CALCULATE MODEL DIMENSIONS

            const box = new THREE.Box3().setFromObject(model);

            const size = box.getSize(new THREE.Vector3());

            const center = box.getCenter(new THREE.Vector3());


            // CENTER MODEL

            model.position.sub(center);


            // NORMALIZE MODEL SCALE

            const maxDimension = Math.max(
                size.x,
                size.y,
                size.z
            );

            if (maxDimension > 0) {

                const scale = 3.2 / maxDimension;

                model.scale.setScalar(scale);

            }


            // ADD MODEL TO SCENE

            scene.add(model);


            // UPDATE CAMERA

            controls.target.set(0, 0, 0);

            controls.update();


            // HIDE LOADING MESSAGE

            status.hidden = true;

            loaded = true;

            loading = false;


            // START RENDERING

            resizeViewer();

            animate();

        },


        function (progress) {

            if (progress.total > 0) {

                const percentage = Math.round(
                    (progress.loaded / progress.total) * 100
                );

                status.textContent =
                    `Loading 3D model... ${percentage}%`;

            }

        },


        function (error) {

            console.error(
                'Error loading Blender model:',
                error
            );

            status.hidden = false;

            status.textContent =
                `Could not load ${modelPath}. Check that the GLB file exists in the models folder.`;

            loading = false;

        }

    );

}


// ANIMATION LOOP

function animate() {

    animationId = requestAnimationFrame(animate);

    if (controls) {
        controls.update();
    }

    if (renderer && scene && camera) {
        renderer.render(scene, camera);
    }

}


// WHEN USER CLICKS BLENDER 3D

window.addEventListener('scoot3d:show-model', function () {

    if (!loaded && !loading) {
        loadModel();
    }

    resizeViewer();

});


// WINDOW RESIZE

window.addEventListener('resize', function () {

    if (!modelContainer.hidden) {
        resizeViewer();
    }

});
