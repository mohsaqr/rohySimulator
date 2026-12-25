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

// Closed tables: one button opens or closes all of them, and a link to a
// heading inside a closed table opens it first.
const lists = [...document.querySelectorAll('details.feature-list')];
const all = document.querySelector('.expand-all');
all?.addEventListener('click', () => {
    const open = lists.some((list) => !list.open);
    for (const list of lists) list.open = open;
    all.textContent = open ? all.dataset.close : all.dataset.open;
});
function openTarget() {
    const id = decodeURIComponent(location.hash.slice(1));
    const inside = id && document.getElementById(id)?.closest('details.feature-list');
    if (inside && !inside.open) {
        inside.open = true;
        document.getElementById(id).scrollIntoView();
    }
}
addEventListener('hashchange', openTarget);
openTarget();
