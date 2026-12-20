import { Component, OnInit } from '@angular/core';
import { TransactionService } from '../../services/transaction.service';
import { AccountService } from '../../services/account.service';
import { CommonModule } from '@angular/common';
import { NgChartsModule } from 'ng2-charts';
import { ChartType } from 'chart.js';
import { UserCurrencyPipe } from '../../user-currency.pipe';
import { PreferencesService } from '../../services/preferences.service';
import { ExpenseCategory } from '../../utils';
import ChartDataLabels, { Context } from 'chartjs-plugin-datalabels';
import { Chart } from 'chart.js';

Chart.register(ChartDataLabels);

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.component.html',
  providers: [AccountService, TransactionService],
  imports: [CommonModule, NgChartsModule, UserCurrencyPipe],
  styleUrls: ['./dashboard.component.css']  
})
export class DashboardComponent implements OnInit {

  public pieChartType: ChartType = 'pie';
  monthlyBudget = 0;
  budgetRemaining = 0;
  budgetUsedPercent = 0;
  public pieChartData: any; 
  public insights: any = {};
  accounts: any[] = [];
  transactions: any[] = [];
  monthlyLabels: string[] = [];
  monthlyIncome: number[] = [];
  monthlyExpenses: number[] = [];

  categoryLabels: string[] = [];
  categoryColors: string[] = [];
  categoryData: number[] = [];

  totalBalance = 0;
  incomeThisMonth = 0;
  expensesThisMonth = 0;
  categoryPercentages: number[] = [];
  averageMonthlySpending: number = 0;
  categoryComparison: any = [];

  dailyBudget: number = 0;
  maxExpenseThisMonth = 0;
  maxExpenseCategory = '';
  chartOptions: any = {};
  spentToday: number = 0;
  show_budget: boolean = false;
  last_update_streak: Date = new Date();
  days_in_budget: number = 0;
  zero_spent_days: number = 0;
  top3ElectiveTransactions: any[] = [];
  totalEatingOut: number = 0;
  totalGroceries: number = 0;
  totalMoft: number = 0;
  totalFood: number = 0;

  constructor(
    private accountsService: AccountService,
    private transactionService: TransactionService,
    private preferencesService: PreferencesService
  ) {}

  async ngOnInit() {
    await this.loadPreferences();
    await this.loadData();
  }

  async loadData() {

    this.accounts = await this.accountsService.getAccounts();
    
    await this.monthChart();
    await this.comparePastMonth();
    this.calculateBudgets();
  }

  async monthChart() {
    const now = new Date();
    let startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    let today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    this.transactions = await this.transactionService.getTransactions(startOfMonth, today);

    this.expensesThisMonth = 0;
    this.maxExpenseThisMonth = 0;
    //Days with no spending
    const datesWithTransactions = new Set(
      this.transactions.map((t: any) => t.occurred_at)
    );
    const daysElapsed = today.getDate();

    this.zero_spent_days = daysElapsed - datesWithTransactions.size;

    this.top3ElectiveTransactions = this.setTop3ElectiveTransactions();

    
    const categoryMap: any = {};
    
    for (const t of this.transactions) {
      const occurred_at = new Date(Date.parse(t.occurred_at));
      
      // key is Month-Year, with month from 1-12
      const key = `${occurred_at.getMonth() + 1}-${occurred_at.getFullYear()}`;
      const amount = Number(t.amount);
      
      if (t.type.toLowerCase() == 'income' || t.categories?.name === 'income') {
        this.incomeThisMonth += amount;
      } else {
        this.expensesThisMonth += amount;
        if (occurred_at.getDate() === now.getDate()) {
          this.spentToday += amount;
        }

        const category = t.categories?.name ?? 'Other';
        
        if (!categoryMap[category]) {
            categoryMap[category] = 0;
        }

        categoryMap[category] += amount;
        if (amount > this.maxExpenseThisMonth && 
            category !== ExpenseCategory.Economii && category !== ExpenseCategory.Rata) {
          this.maxExpenseThisMonth = amount;
          this.maxExpenseCategory = category;
        }
        if (category === ExpenseCategory.Food) {
          this.totalFood += amount;
          this.totalGroceries += t.note.toLowerCase().includes('groceries') ? amount : 0;
          this.totalEatingOut += t.note.toLowerCase().includes('oras') ? amount : 0;
          this.totalMoft += t.note.toLowerCase().includes('moft') ? amount : 0;
        }
      }
    }
    this.categoryLabels = Object.keys(categoryMap);
    this.categoryData = Object.values(categoryMap);

    const sumSpending = this.categoryData.reduce((a, b) => a + b, 0);
    this.categoryPercentages = this.categoryData.map(d => (d / sumSpending) * 100);

    this.chartOptions = {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        datalabels: {
          color: '#fff',
          font: {
            weight: 'bold',
            size: 12
          },
          formatter: (value:number, context: Context) => {
            const data = context.chart.data.datasets[0].data as number[];
            const total = data.reduce((a, b) => a + b, 0);
            const percentage = ((value / total) * 100).toFixed(1);
            return percentage + '%';
          }
        },
        legend: {
          position: 'bottom',
          labels: {
            padding: 20,
            boxWidth: 14,
            font: { size: 13}
          }
        }
      }
    }

    this.categoryColors = [
      '#d60909',
      '#f97316',
      '#ec4899',
      '#eab308', 
      '#22c55e',
      '#06b6d4',
      '#3b82f6',
      '#8b5cf6', 
      '#f9acff',
      '#185f80',
      '#64748b',
      '#3716b2', 
      '#b0721a',
      '#000000',
      
    ];
    const shuffle = (arr: string[]) => {
      arr.sort(() => Math.random() - 0.5);
    }
    shuffle(this.categoryColors);

    this.pieChartData = {
      labels: this.categoryLabels,
      datasets: [
        {
          data: this.categoryData,
          backgroundColor: this.categoryColors,
          borderWidth: 2,
          borderRadius: 6,
          spacing: 4
        }
      ]
    };
  }
  
async comparePastMonth() {
    const now = new Date();
    let startDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    let endDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    this.transactions = await this.transactionService.getTransactions(startDate, endDate);

    if (!this.transactions.length) return;

    const groupedByMonth: Record<string, number> = {};
    const currentMonthKey = `${now.getMonth()+1}-${now.getFullYear()}`;
    const previousMonthKey = `${now.getMonth()}-${now.getFullYear()}`

    const categoryCurrentMonth: Record<string, number> = {};
    const categoryPreviousMonth: Record<string, number> = {};

    for (const tx of this.transactions) {
      if (tx.type.toLowerCase() === 'income')
        continue;
      const occurred_at = new Date(Date.parse(tx.occurred_at));
      // key is Month-Year, with month from 1-12
      const monthKey = `${occurred_at.getMonth()+1}-${occurred_at.getFullYear()}`;
      // --- Monthly totals
      groupedByMonth[monthKey] =
        (groupedByMonth[monthKey] || 0) + (tx.type === 'expense' ? tx.amount : 0);

      const category = tx.categories?.name ?? 'Other';
      // --- Current month total
      if (monthKey === currentMonthKey) {
        categoryCurrentMonth[category] =
          (categoryCurrentMonth[category] || 0) + tx.amount;
      }

      // --- Previous month
      if (monthKey === previousMonthKey) {
        categoryPreviousMonth[category] =
          (categoryPreviousMonth[category] || 0) + tx.amount;
      }
    };

    const months = Object.keys(groupedByMonth).length;
    const totalSpending = Object.values(groupedByMonth).reduce((a, b) => a + b, 0);

    this.averageMonthlySpending = totalSpending / months;

    // --- Category comparison
    this.categoryComparison = Object.keys(categoryCurrentMonth).map(cat => {
      const current = categoryCurrentMonth[cat] || 0;
      const previous = categoryPreviousMonth[cat] || 0;
      if (!current || !previous) return null;   // remove missing data
      
      const diff = current - previous;
      let percentChange = diff > 0 ? 
        '+' +(diff / previous * 100).toFixed(1) + '%' :
        ((diff / previous) * 100).toFixed(1) + '%';
      if (diff === 0) {
        percentChange = '~';
      }
      
      return {
        category: cat,
        current,
        previous,
        diff,
        percent: percentChange 
      };
    }).filter(Boolean) // remove nulls;
    console.log(this.categoryComparison);
  }

  async calculateBudgets() {
    const now = new Date();
    if (this.show_budget && this.monthlyBudget > 0) {
      this.budgetRemaining = this.monthlyBudget - this.expensesThisMonth;
      let lastDayThisMonth = (now.getMonth() === 3 || now.getMonth() === 5 || 
        now.getMonth() === 8 || now.getMonth() === 10) ?
      30 : 31;
      if (now.getMonth() === 1) lastDayThisMonth = 28;
      const daysLeft = lastDayThisMonth - now.getDate() + 1; // add one for current day
      this.dailyBudget = daysLeft > 0 ? this.budgetRemaining / daysLeft : 0;
      // budget streak 
      if (now > this.last_update_streak) {
        if (this.spentToday <= this.dailyBudget){
          this.days_in_budget = (this.days_in_budget || 0) + 1;
        }
        else {
          this.days_in_budget = 0;
        } 
        this.last_update_streak = now;

        let { data } = await this.preferencesService.getPreferences();
        data.days_in_budget = this.days_in_budget;
        data.last_update_streak = now;
        
        await this.preferencesService.updatePreferences(data);
      }

      this.budgetUsedPercent =
        (this.expensesThisMonth / this.monthlyBudget) * 100;
    }
  }

  setTop3ElectiveTransactions() {
    return this.transactions
      .filter((t: any) => t.type === 'expense' && 
      t.categories?.name !== ExpenseCategory.Economii && 
      t.categories?.name !== ExpenseCategory.Rata &&
      t.categories?.name !== ExpenseCategory.Facturi &&
      t.note?.toLowerCase().includes('gym') === false &&
      t.note?.toLowerCase().includes('calmly') === false
      )
      .sort((a: any, b: any) => b.amount - a.amount)
      .slice(0, 3);
  }

  async loadPreferences() {
    const { data } = await this.preferencesService.getPreferences();
    if (data?.show_budget){
      this.show_budget = data.show_budget;
      if (data?.monthly_budget) {
        this.monthlyBudget = Number(data.monthly_budget);
      }
    }
    if (data?.last_update_streak){
      this.last_update_streak = new Date(data.last_update_streak);
    }
    if (data?.days_in_budget){
      this.days_in_budget = Number(data.days_in_budget);
    }
  }

async generateMonthReport(year: number, month: number) {

  // month is 1-12 here
  const startOfMonth = new Date(year, month - 1, 1);

  // Last day of selected month
  const endOfMonth = new Date(year, month, 0);

  this.transactions = await this.transactionService.getTransactions(
    startOfMonth,
    endOfMonth
  );

  // Reset calculated values
  this.expensesThisMonth = 0;
  this.incomeThisMonth = 0;
  this.spentToday = 0;
  this.maxExpenseThisMonth = 0;
  this.maxExpenseCategory = '';
  this.totalFood = 0;
  this.totalGroceries = 0;
  this.totalEatingOut = 0;
  this.totalMoft = 0;

  // Days with no spending
  const datesWithTransactions = new Set(
    this.transactions.map((t: any) => t.occurred_at)
  );

  const daysInMonth = endOfMonth.getDate();

  this.zero_spent_days =
    daysInMonth - datesWithTransactions.size;

  // Top 3 elective transactions
  this.top3ElectiveTransactions =
    this.setTop3ElectiveTransactions();

  // Categories
  const categoryMap: any = {};

  for (const t of this.transactions) {

    const occurredAt = new Date(
      Date.parse(t.occurred_at)
    );

    const amount = Number(t.amount);

    if (
      t.type?.toLowerCase() === 'income' ||
      t.categories?.name === 'income'
    ) {
      this.incomeThisMonth += amount;
      continue;
    }

    this.expensesThisMonth += amount;

    const category =
      t.categories?.name ?? 'Other';

    if (!categoryMap[category]) {
      categoryMap[category] = 0;
    }

    categoryMap[category] += amount;

    // Largest expense
    if (
      amount > this.maxExpenseThisMonth &&
      category !== ExpenseCategory.Economii &&
      category !== ExpenseCategory.Rata
    ) {
      this.maxExpenseThisMonth = amount;
      this.maxExpenseCategory = category;
    }

    // Food
    if (category === ExpenseCategory.Food) {

      this.totalFood += amount;

      const note =
        (t.note ?? '').toLowerCase();

      if (note.includes('groceries')) {
        this.totalGroceries += amount;
      }

      if (note.includes('oras')) {
        this.totalEatingOut += amount;
      }

      if (note.includes('moft')){
        this.totalMoft += amount;
      }
    }
  }

  // Pie chart data
  this.categoryLabels =
    Object.keys(categoryMap);

  this.categoryData =
    Object.values(categoryMap);

  const sumSpending =
    this.categoryData.reduce(
      (a: number, b: number) => a + b,
      0
    );

  this.categoryPercentages =
    this.categoryData.map(
      (d: number) => (d / sumSpending) * 100
    );

  this.pieChartData = {
    labels: this.categoryLabels,
    datasets: [
      {
        data: this.categoryData,
        backgroundColor: this.categoryColors,
        borderWidth: 2,
        borderRadius: 6,
        spacing: 4
      }
    ]
  };
}

}
