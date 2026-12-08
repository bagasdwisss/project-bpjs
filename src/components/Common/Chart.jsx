import React from 'react';
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend } from 'chart.js';
import { Line } from 'react-chartjs-2';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Title, Tooltip, Legend);

export const Chart = ({ title ='Chart' }) => {
  const options = {
    responsive: true,
    plugins: {
      legend: {
        position: 'top',
        labels: { color: '#A1A1AA' },
      },
      title: {
        display: true,
        text: title,
        color: '#FFFFFF',
      },
    },
    scales: {
      x: {
        ticks: { color: '#A1A1AA' },
        grid: { color: 'rgba(255, 255, 255, 0.05)' },
      },
      y: {
        ticks: { color: '#A1A1AA' },
        grid: { color: 'rgba(255, 255, 255, 0.05)' },
      },
    },
  };

  const labels = ['January', 'February', 'March', 'April', 'May', 'June', 'July'];

  const data = {
    labels,
    datasets: [
      {
        label: 'Dataset 1',
        data: labels.map(() => Math.random() * 1000),
        borderColor: '#10B981',
        backgroundColor: 'rgba(16, 185, 129, 0.25)',
      },
      {
        label: 'Dataset 2',
        data: labels.map(() => Math.random() * 1000),
        borderColor: '#8B5CF6',
        backgroundColor: 'rgba(139, 92, 246, 0.25)',
      },
    ],
  };

  return (
    <div className="w-full h-full">
      <Line options={options} data={data} />
    </div>
  );
};
