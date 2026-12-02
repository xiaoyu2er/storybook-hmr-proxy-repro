export default { title: 'Button' };

export const Primary = {
  render: () => {
    const button = document.createElement('button');
    button.textContent = 'Edit me and save to test HMR';
    return button;
  },
};
