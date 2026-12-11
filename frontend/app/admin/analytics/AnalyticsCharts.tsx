'use client';

import type { ReactNode } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AdminAnalytics } from '@/lib/admin-types';

const COLORS = ['#1d4ed8', '#16a34a', '#d97706', '#dc2626', '#7c3aed'];

function Card({ title, empty, children }: { title: string; empty: boolean; children: ReactNode }) {
  return (
    <section className="rounded-xl border bg-white p-4 text-gray-900">
      <h2 className="mb-3 text-sm font-semibold">{title}</h2>
      {empty ? (
        <p className="flex h-64 items-center justify-center text-sm text-gray-500">No data for this period.</p>
      ) : (
        <div className="h-64">{children}</div>
      )}
    </section>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border bg-white p-4 text-gray-900">
      <p className="text-xs uppercase tracking-wide text-gray-600">{label}</p>
      <p className="mt-1 text-2xl font-semibold">{value}</p>
    </div>
  );
}

export function AnalyticsCharts({ data }: { data: AdminAnalytics }) {
  const totalBookings = data.bookingsPerDay.reduce((sum, d) => sum + d.count, 0);
  const totalRevenue = data.revenuePerDay.reduce((sum, d) => sum + d.revenue, 0);
  const totalUsers = data.usersByRole.reduce((sum, d) => sum + d.count, 0);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Bookings" value={String(totalBookings)} />
        <Stat label="Revenue" value={totalRevenue.toFixed(2)} />
        <Stat label="Users" value={String(totalUsers)} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Bookings per day" empty={data.bookingsPerDay.length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data.bookingsPerDay}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Line type="monotone" dataKey="count" name="Bookings" stroke="#1d4ed8" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </Card>

        <Card title="Revenue per day" empty={data.revenuePerDay.length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.revenuePerDay}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis />
              <Tooltip />
              <Bar dataKey="revenue" name="Revenue" fill="#16a34a" />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        <Card title="Top destinations" empty={data.topDestinations.length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.topDestinations} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis type="number" allowDecimals={false} />
              <YAxis type="category" dataKey="city" width={90} />
              <Tooltip />
              <Bar dataKey="count" name="Bookings" fill="#d97706" />
            </BarChart>
          </ResponsiveContainer>
        </Card>

        <Card title="Users by role" empty={data.usersByRole.length === 0}>
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={data.usersByRole} dataKey="count" nameKey="role" label>
                {data.usersByRole.map((_, i) => (
                  <Cell key={i} fill={COLORS[i % COLORS.length]} />
                ))}
              </Pie>
              <Legend />
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </Card>
      </div>
    </div>
  );
}