document.addEventListener('DOMContentLoaded', function () {

    // Upload functionality
    const dropZone = document.getElementById('dropZone');
    const fileInput = document.getElementById('fileInput');
    const uploadForm = document.getElementById('uploadForm');
    const uploadProgress = document.getElementById('uploadProgress');
    const progressBar = document.getElementById('progressBar');
    const progressText = document.getElementById('progressText');

    if (dropZone && fileInput && uploadForm && uploadProgress && progressBar && progressText) {
        // Prevent default drag behaviors
        ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
            dropZone.addEventListener(eventName, preventDefaults, false);
        });

        function preventDefaults(e) {
            e.preventDefault();
            e.stopPropagation();
        }

        // Highlight drop zone when dragging files over it
        ['dragenter', 'dragover'].forEach(eventName => {
            dropZone.addEventListener(eventName, () => dropZone.classList.add('bg-blue-50', 'dark:bg-gray-600'), false);
        });

        ['dragleave', 'drop'].forEach(eventName => {
            dropZone.addEventListener(eventName, () => dropZone.classList.remove('bg-blue-50', 'dark:bg-gray-600'), false);
        });

        // Handle dropped files
        dropZone.addEventListener('drop', handleDrop, false);

        function handleDrop(e) {
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                fileInput.files = files; // Assign dropped files to the file input
                updir = currentDir;
                handleFiles(updir);
            }
        }

        // Handle file input change
        fileInput.addEventListener('change', handleFiles);

        // Click on drop zone to trigger file input
        dropZone.addEventListener('click', () => fileInput.click());

        // Function to handle files
        function handleFiles(updir) {
            uploadProgress.classList.remove('hidden');
            progressBar.style.width = '0%';
            progressText.textContent = 'Uploading...';

            const formData = new FormData(uploadForm);
            formData.append('updir', currentDir);
            formData.append('csrf', csrf); // Append CSRF token

            fetch('', {
                method: 'POST',
                body: formData,
            })
                .then(response => response.json())
                .then(data => {
                    if (data.success) {
                        progressText.textContent = 'Upload complete!';
                        setTimeout(() => uploadProgress.classList.add('hidden'), 3000);
                        // Only refresh if the initiating tab is still active.
                        const fm = document.getElementById('fileManagerUI');
                        if (fm && !fm.classList.contains('hidden')) loadDirectory(currentDir, 1, csrf, key, isEnc);
                    } else {
                        progressText.textContent = data.error || 'Upload failed. Please try again.';
                    }
                })
                .catch(error => {
                    progressText.textContent = 'Upload failed. Please try again.';
                    console.error('Error:', error);
                });
        }
    }

});
