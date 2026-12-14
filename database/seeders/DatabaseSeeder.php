<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $this->call(AdminSeeder::class);

        // Ready-made donor and NGO accounts for local development only.
        if (app()->environment('local')) {
            $this->call(DevSeeder::class);
        }
    }
}
