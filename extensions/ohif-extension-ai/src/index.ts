import PRETEXTTool from './panels/PRETEXTTool';

const ohifExtensionAI = {
  id: 'ohif-extension-ai',
  getPanelModule: () => {
    return [
      {
        name: 'PRETEXTTool',
        iconName: 'tab-linear',
        iconLabel: 'PRETEXT',
        label: 'PRETEXT Staging',
        component: PRETEXTTool,
      },
    ];
  },
};

export default ohifExtensionAI;
