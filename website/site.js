// Article figures can be inspected with a pointer or the keyboard.
const viewer = document.getElementById('lightbox');
const enlarged = viewer.querySelector('img');
viewer.addEventListener('click', (event) => {
    if (event.target !== enlarged) viewer.close();
});
viewer.addEventListener('close', () => enlarged.removeAttribute('src'));

for (const image of document.querySelectorAll('.shot:not(.portrait) img')) {
    image.setAttribute('role', 'button');
    image.setAttribute('aria-haspopup', 'dialog');
    image.tabIndex = 0;
    image.addEventListener('click', () => {
        enlarged.src = image.currentSrc || image.src;
        enlarged.alt = image.alt;
        viewer.showModal();
    });
    image.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            image.click();
        }
    });
}
